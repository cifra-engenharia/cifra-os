import "server-only";
import { randomUUID } from "node:crypto";
import {
  Prisma,
  type PrismaClient,
  type ResultadoEntregaNotificacao,
  type StatusEntregaNotificacao,
} from "@/generated/prisma/client";
import { writeAdminAudit } from "@/core/audit/admin-audit";
import { PendenciaService } from "../pendencias/pendencias.service";
import {
  PrismaPendenciaRepository,
  PrismaPendenciaTransaction,
} from "../pendencias/pendencias.repository";
import type { MensagemEntrega, ResultadoSMTP } from "./entregas.service";
import { gestoresDePerfis } from "./eventos.repository";

export interface EntregaRepository {
  adquirir(owner: string): Promise<boolean>;
  liberar(owner: string): Promise<void>;
  recuperar(owner: string, limit: number): Promise<number>;
  reservar(owner: string, eventoId?: string): Promise<MensagemEntrega | null>;
  iniciar(
    id: string,
    token: string,
    owner: string,
    smtpRevisao?: number | null,
  ): Promise<boolean | "BLOQUEADA">;
  concluir(
    id: string,
    token: string,
    owner: string,
    outcome: ResultadoSMTP,
  ): Promise<StatusEntregaNotificacao | null>;
}
const include = { destinatario: { include: { evento: true } } } as const;
type RecordEntrega = Prisma.EntregaNotificacaoGetPayload<{
  include: typeof include;
}>;

export class PrismaEntregaRepository implements EntregaRepository {
  private readonly pendencias: PendenciaService;
  constructor(private readonly prisma: PrismaClient) {
    this.pendencias = new PendenciaService(
      new PrismaPendenciaRepository(prisma),
      async () => {
        throw new Error("Operação interna indisponível.");
      },
    );
  }

  private transaction<T>(
    fn: (tx: Prisma.TransactionClient) => Promise<T>,
    maxWait = 500,
  ) {
    return this.prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SET LOCAL lock_timeout = '500ms'`;
        await tx.$executeRaw`SET LOCAL statement_timeout = '1000ms'`;
        return fn(tx);
      },
      { maxWait, timeout: 1500 },
    );
  }

  private async now(tx: Prisma.TransactionClient) {
    const [row] = await tx.$queryRaw<
      { now: Date }[]
    >`SELECT clock_timestamp() AS now`;
    return row.now;
  }

  private async owns(tx: Prisma.TransactionClient, owner: string) {
    // Lock the singleton until the short transaction commits. Every mutation is fenced.
    const rows = await tx.$queryRaw<{ id: number }[]>`
      SELECT id FROM reserva_processamento_notificacao
      WHERE id = 1 AND execucao_id = ${owner}::uuid AND reserva_ate > clock_timestamp()
      FOR UPDATE`;
    return rows.length === 1;
  }

  adquirir(owner: string) {
    // Only startup may establish a cold connection. The service's 20s budget
    // includes this wait; delivery/finalization transactions keep 500ms.
    return this.transaction(async (tx) => {
      const changed = await tx.$executeRaw`
        UPDATE reserva_processamento_notificacao SET execucao_id = ${owner}::uuid,
          reserva_ate = clock_timestamp() + interval '60 seconds'
        WHERE id = 1 AND (reserva_ate IS NULL OR reserva_ate <= clock_timestamp())`;
      return changed === 1;
    }, 2000);
  }

  async liberar(owner: string) {
    await this.transaction((tx) =>
      tx.reservaProcessamentoNotificacao.updateMany({
        where: { id: 1, execucaoId: owner },
        data: { execucaoId: null, reservaAte: null },
      }),
    );
  }

  recuperar(owner: string, limit: number) {
    return this.transaction(async (tx) => {
      if (!(await this.owns(tx, owner))) return 0;
      const now = await this.now(tx);
      const expired = await tx.entregaNotificacao.findMany({
        where: { status: "PROCESSANDO", reservaAte: { lte: now } },
        include,
        orderBy: [{ reservaAte: "asc" }, { id: "asc" }],
        take: Math.min(limit, 5),
      });
      for (const item of expired) {
        const attempt = await tx.tentativaEntregaNotificacao.findUnique({
          where: { execucaoId: item.execucaoId! },
        });
        if (attempt) {
          await this.finish(tx, item, owner, "INTERROMPIDA", now);
        } else {
          // Reserved but never started: there was no SMTP call, so it is safe to resume.
          await tx.entregaNotificacao.update({
            where: { id: item.id },
            data: { status: "PENDENTE", execucaoId: null, reservaAte: null },
          });
        }
      }
      return expired.length;
    });
  }

  reservar(owner: string, eventoId?: string) {
    return this.transaction(async (tx) => {
      if (!(await this.owns(tx, owner))) return null;
      const now = await this.now(tx);
      const item = await tx.entregaNotificacao.findFirst({
        where: {
          status: "PENDENTE",
          proximaTentativaEm: { lte: now },
          destinatario: { canal: "EMAIL", ...(eventoId ? { eventoId } : {}) },
        },
        include,
        orderBy: [{ proximaTentativaEm: "asc" }, { id: "asc" }],
      });
      if (!item) return null;
      const execucaoId = randomUUID();
      await tx.entregaNotificacao.update({
        where: { id: item.id },
        data: {
          status: "PROCESSANDO",
          execucaoId,
          reservaAte: new Date(now.getTime() + 60_000),
        },
      });
      return {
        id: item.id,
        execucaoId,
        email: item.destinatario.email!,
        titulo: item.destinatario.evento.titulo,
        conteudo: item.destinatario.evento.conteudo,
        ...(item.destinatario.evento.tipo === "CADASTRO_CONFIRMADO" && {
          cadastroUsuarioId: item.destinatario.evento.alvoId,
        }),
      };
    });
  }

  iniciar(
    id: string,
    token: string,
    owner: string,
    smtpRevisao?: number | null,
  ) {
    return this.transaction(async (tx) => {
      if (smtpRevisao !== undefined) {
        const chave = "notificacoes.smtp.senha";
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${chave}))`;
        const secret = await tx.secret.findUnique({
          where: { chave },
          select: { gestao: true },
        });
        if (
          (secret?.gestao?.revisao ?? null) !== smtpRevisao ||
          (secret && !secret.gestao) ||
          (secret?.gestao?.ativa && secret.gestao.status !== "VALIDA")
        )
          return false;
      }
      if (!(await this.owns(tx, owner))) return false;
      const now = await this.now(tx);
      const item = await tx.entregaNotificacao.findFirst({
        where: {
          id,
          status: "PROCESSANDO",
          execucaoId: token,
          reservaAte: { gt: now },
        },
        include,
      });
      if (!item) return false;
      const manual = await tx.reenvioNotificacao.findUnique({
        where: {
          entregaId_numero: { entregaId: id, numero: item.tentativas + 1 },
        },
      });
      if (
        manual?.finalizadaEm ||
        (!manual &&
          (item.tentativasManuais > 0 || item.tentativas >= item.maxTentativas))
      )
        return false;
      const previous = await tx.tentativaEntregaNotificacao.findUnique({
        where: { execucaoId: token },
      });
      if (previous) return false;
      await tx.tentativaEntregaNotificacao.create({
        data: {
          entregaId: id,
          numero: item.tentativas + 1,
          execucaoId: token,
          iniciadaEm: now,
        },
      });
      await tx.entregaNotificacao.update({
        where: { id },
        data: {
          tentativas: { increment: 1 },
          ...(manual ? { tentativasManuais: { increment: 1 } } : {}),
          primeiraTentativaEm: item.primeiraTentativaEm ?? now,
          ultimaTentativaEm: now,
        },
      });
      const { evento, usuarioId, email } = item.destinatario;
      if (evento.tipo === "CADASTRO_CONFIRMADO") {
        const autorizado =
          usuarioId &&
          email &&
          (await tx.usuario.findFirst({
            where: { ...gestoresDePerfis, id: usuarioId, email },
            select: { id: true },
          }));
        if (!autorizado) return "BLOQUEADA" as const;
      }
      return true;
    });
  }

  concluir(id: string, token: string, owner: string, outcome: ResultadoSMTP) {
    return this.transaction(async (tx) => {
      if (!(await this.owns(tx, owner))) return null;
      const now = await this.now(tx);
      const item = await tx.entregaNotificacao.findFirst({
        where: {
          id,
          status: "PROCESSANDO",
          execucaoId: token,
          reservaAte: { gt: now },
        },
        include,
      });
      if (!item) return null;
      const attempt = await tx.tentativaEntregaNotificacao.findUnique({
        where: { execucaoId: token },
      });
      if (!attempt || attempt.resultado) return null;
      return this.finish(tx, item, owner, outcome, now);
    });
  }

  private async finish(
    tx: Prisma.TransactionClient,
    item: RecordEntrega,
    requestId: string,
    outcome: ResultadoEntregaNotificacao,
    now: Date,
  ) {
    const manual = await tx.reenvioNotificacao.findUnique({
      where: {
        entregaId_numero: { entregaId: item.id, numero: item.tentativas },
      },
    });
    const retry =
      !manual &&
      outcome === "TEMPORARIA" &&
      item.tentativas < item.maxTentativas;
    const status =
      outcome === "ACEITA" ? "ENVIADA" : retry ? "PENDENTE" : "FALHA";
    const resultado = outcome === "TEMPORARIA" && !retry ? "ESGOTADA" : outcome;
    let pendenciaId = item.pendenciaId;
    if (status === "FALHA" && item.destinatario.evento.pendenciaEmFalha) {
      const pending = await this.pendencias.registrarOcorrencia(
        {
          modulo: "ADMIN",
          tipo: "FALHA_ENTREGA_NOTIFICACAO",
          origem: "ENTREGA_NOTIFICACAO",
          alvo: item.id,
          eventoId: item.id,
          ocorridoEm: now,
          prioridade: "ALTA",
          responsavelId: null,
          descricao:
            resultado === "INCERTA" || resultado === "INTERROMPIDA"
              ? "Aceitação SMTP incerta. Conferir antes de autorizar novo envio."
              : "Entrega de notificação falhou. Conferir configuração e destinatário antes de novo envio.",
        },
        { actorId: null, requestId },
        new PrismaPendenciaTransaction(tx),
      );
      pendenciaId = pending.id;
    }
    await tx.tentativaEntregaNotificacao.update({
      where: { execucaoId: item.execucaoId! },
      data: { resultado, finalizadaEm: now },
    });
    if (manual) {
      await tx.reenvioNotificacao.update({
        where: { id: manual.id },
        data: { resultado, finalizadaEm: now },
      });
      await writeAdminAudit(tx, {
        entity: "REENVIO_NOTIFICACAO",
        entityId: manual.id,
        action: status === "ENVIADA" ? "ENVIO" : "FALHA",
        actorId: manual.executorId,
        requestId: manual.requestId,
        after: {
          entregaId: item.id,
          destinatario: item.destinatario.email,
          canal: "EMAIL",
          numero: manual.numero,
          aceitaRisco: manual.aceitaRisco,
          conferenciaRegistrada: manual.conferencia.length > 0,
          resultado,
        },
        changedFields: ["resultado"],
        severity: status === "FALHA" ? "ALTA" : "NORMAL",
      });
    }
    await tx.entregaNotificacao.update({
      where: { id: item.id },
      data: {
        status,
        resultado,
        pendenciaId,
        execucaoId: null,
        reservaAte: null,
        ...(retry
          ? {
              proximaTentativaEm: new Date(
                now.getTime() +
                  item.intervalosMinutos[item.tentativas - 1] * 60_000,
              ),
            }
          : {}),
      },
    });
    await writeAdminAudit(tx, {
      entity: "ENTREGA_NOTIFICACAO",
      entityId: item.id,
      action: status === "ENVIADA" ? "ENVIO" : "FALHA",
      actorId: null,
      requestId,
      after: { status, resultado, tentativas: item.tentativas, pendenciaId },
      changedFields: ["status", "resultado", "tentativas", "pendenciaId"],
      severity: status === "FALHA" ? "ALTA" : "NORMAL",
    });
    return status;
  }
}
