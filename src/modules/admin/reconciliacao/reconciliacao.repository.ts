import "server-only";
import { randomUUID } from "node:crypto";
import {
  Prisma,
  type PrismaClient,
  type TentativaReconciliacao,
} from "@/generated/prisma/client";
import { writeAdminAudit } from "@/core/audit/admin-audit";
import { acquirePerfisLock } from "../perfis/perfis-lock";
import { PrismaUsuarioEmailRepository } from "../usuarios/usuario-email.repository";
import { PrismaAdminTransferTransaction } from "../substituicao-admin/substituicao-admin.repository";
import { OPEN_TRANSFER } from "../substituicao-admin/substituicao-admin.contracts";
import { PendenciaService } from "../pendencias/pendencias.service";
import {
  PrismaPendenciaRepository,
  PrismaPendenciaTransaction,
} from "../pendencias/pendencias.repository";
import { createAdminLogger } from "../logging";
import {
  ReconciliacaoError,
  type Origem,
  type Tentativa,
  type ReconciliacaoRepository,
  type Operacao,
  type Correcao,
  type ContextoReconciliacao,
} from "./reconciliacao.contracts";

const pending = { OR: [{ resultado: null }, { resultado: "INCERTA" }] };
const present = (row: TentativaReconciliacao): Tentativa => ({
  id: row.id,
  origem: row.origem as Tentativa["origem"],
  operacaoId: row.operacaoId,
  acao: row.acao as Tentativa["acao"],
  executorId: row.executorId,
  versao: row.versao,
  requestId: row.requestId,
  etapa: row.etapa as Tentativa["etapa"],
  resultado: row.resultado as Tentativa["resultado"],
});
function identity(op: Operacao) {
  return {
    modulo: "ADMIN",
    tipo:
      op.origem === "EMAIL"
        ? "INCONSISTENCIA_EMAIL"
        : "INCONSISTENCIA_SUBSTITUICAO_ADMIN",
    origem: op.origem === "EMAIL" ? "ALTERACAO_EMAIL" : "SUBSTITUICAO_ADMIN",
    alvo: op.origem === "EMAIL" ? op.registro.usuarioId : op.registro.id,
  };
}

export class PrismaReconciliacaoRepository implements ReconciliacaoRepository {
  private readonly pendencias: PendenciaService;
  constructor(private readonly db: PrismaClient) {
    this.pendencias = new PendenciaService(
      new PrismaPendenciaRepository(db),
      async () => {
        throw new Error("Contrato interno.");
      },
    );
  }
  async list(pagina: number) {
    // Paginate each bounded producer independently; no Auth-wide scan.
    const [emails, transfers] = await Promise.all([
      this.db.alteracaoEmailUsuario.findMany({
        where: {
          status: { in: ["PREPARADA", "COMPENSANDO", "INCONSISTENTE"] },
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 20,
        skip: (pagina - 1) * 20,
        select: { id: true, emailNovo: true, status: true },
      }),
      this.db.substituicaoAdmin.findMany({
        where: { status: { in: [...OPEN_TRANSFER] } },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 20,
        skip: (pagina - 1) * 20,
        select: { id: true, email: true, status: true },
      }),
    ]);
    return [
      ...emails.map((r) => ({
        origem: "EMAIL" as const,
        id: r.id,
        email: r.emailNovo,
        status: r.status,
      })),
      ...transfers.map((r) => ({ origem: "SUBSTITUICAO" as const, ...r })),
    ];
  }
  async history(origem: Origem, operacaoId: string) {
    return (
      await this.db.tentativaReconciliacao.findMany({
        where: { origem, operacaoId },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 100,
      })
    ).map(present);
  }
  private transaction<T>(work: (tx: Prisma.TransactionClient) => Promise<T>) {
    return this.db.$transaction(work, { maxWait: 5000, timeout: 15000 });
  }
  private async read(
    tx: Prisma.TransactionClient,
    origem: Origem,
    id: string,
  ): Promise<Operacao> {
    if (origem === "EMAIL") {
      const r = await tx.alteracaoEmailUsuario.findUnique({
        where: { id },
        include: { usuario: true },
      });
      if (!r) throw new ReconciliacaoError("NAO_ENCONTRADO");
      return { origem, registro: r, usuario: r.usuario };
    }
    const r = await tx.substituicaoAdmin.findUnique({ where: { id } });
    if (!r) throw new ReconciliacaoError("NAO_ENCONTRADO");
    return { origem, registro: r };
  }
  async withOperation<T>(
    origem: Origem,
    id: string,
    actorId: string,
    work: (ctx: ContextoReconciliacao) => Promise<T>,
  ): Promise<T> {
    const execution = randomUUID();
    const run = async () => {
      if (origem === "SUBSTITUICAO")
        await this.transaction(async (tx) => {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended('admin.transfer', 0))`;
          const transfer = new PrismaAdminTransferTransaction(
            tx,
            this.pendencias,
          );
          if (!(await transfer.currentAdmin(actorId)))
            throw new ReconciliacaoError("NEGADO");
          const op = await transfer.find(id);
          if (!op) throw new ReconciliacaoError("NAO_ENCONTRADO");
          if (op.adminOrigemId !== actorId)
            throw new ReconciliacaoError("NEGADO");
          if (op.execucaoId && op.reservaAte && op.reservaAte > new Date())
            throw new ReconciliacaoError("EM_ANDAMENTO");
          await tx.substituicaoAdmin.update({
            where: { id },
            data: {
              execucaoId: execution,
              reservaAte: new Date(Date.now() + 600000),
            },
          });
        });
      const transaction = <R>(
        fn: (tx: Prisma.TransactionClient, op: Operacao) => Promise<R>,
      ) =>
        this.transaction(async (tx) => {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended('admin.transfer', 0))`;
          if (origem === "EMAIL") await acquirePerfisLock(tx);
          if (
            !(await new PrismaAdminTransferTransaction(
              tx,
              this.pendencias,
            ).currentAdmin(actorId))
          )
            throw new ReconciliacaoError("NEGADO");
          const op = await this.read(tx, origem, id);
          if (
            op.origem === "SUBSTITUICAO" &&
            (op.registro.execucaoId !== execution ||
              !op.registro.reservaAte ||
              op.registro.reservaAte <= new Date())
          )
            throw new ReconciliacaoError("CONFLITO");
          return fn(tx, op);
        });
      const ctx: ContextoReconciliacao = {
        read: () => transaction(async (_tx, op) => op),
        attempt: (key) =>
          transaction(async (tx) => {
            const r = await tx.tentativaReconciliacao.findUnique({
              where: { id: key },
            });
            return r ? present(r) : null;
          }),
        begin: (input, requestId) =>
          transaction(async (tx, op) => {
            if (
              await tx.tentativaReconciliacao.findFirst({
                where: { origem, operacaoId: id, ...pending },
              })
            )
              throw new ReconciliacaoError("EM_ANDAMENTO");
            await this.validate(tx, op, input.versao, input.acao);
            const attempt = present(
              await tx.tentativaReconciliacao.create({
                data: {
                  id: input.id,
                  origem,
                  operacaoId: id,
                  emailId: origem === "EMAIL" ? id : null,
                  substituicaoId: origem === "SUBSTITUICAO" ? id : null,
                  acao: input.acao,
                  executorId: actorId,
                  versao: input.versao,
                  requestId,
                },
              }),
            );
            await this.block(tx, op);
            await this.occurrence(tx, op, attempt.id, actorId, requestId);
            await this.audit(tx, attempt, "CRIACAO");
            return attempt;
          }),
        step: (attempt, etapa) =>
          transaction(async (tx, op) => {
            await this.validate(tx, op, attempt.versao, attempt.acao);
            if (
              attempt.etapa !== "CONSULTA" &&
              !(attempt.etapa === "CRIACAO" && etapa === "EXCLUSAO")
            )
              throw new ReconciliacaoError("CONFLITO");
            const changed = await tx.tentativaReconciliacao.updateMany({
              where: { id: attempt.id, etapa: attempt.etapa, ...pending },
              data: { etapa, resultado: null },
            });
            if (changed.count !== 1) throw new ReconciliacaoError("CONFLITO");
            if (op.origem === "EMAIL" && etapa === "EMAIL")
              await tx.alteracaoEmailUsuario.update({
                where: { id },
                data: {
                  authEscritaIncerta: true,
                  authTentativaId: attempt.id,
                  authEmailAlvo:
                    attempt.acao === "CONCLUIR_EMAIL"
                      ? op.registro.emailNovo
                      : op.registro.emailAnterior,
                },
              });
            if (op.origem === "SUBSTITUICAO" && etapa === "CRIACAO")
              await tx.substituicaoAdmin.update({
                where: { id },
                data: { criacaoIncerta: true },
              });
            // Confirmed ownership before deletion also discharges an earlier uncertain create.
            if (op.origem === "SUBSTITUICAO" && etapa === "EXCLUSAO")
              await tx.substituicaoAdmin.update({
                where: { id },
                data: { criacaoIncerta: false, identidadeConfirmada: true },
              });
            const next = { ...attempt, etapa, resultado: null };
            await this.audit(tx, next, "ATUALIZACAO");
            return next;
          }),
        finish: async (attempt, resultado, correcao) => {
          const saved = await transaction(async (tx, op) => {
            const stored = await tx.tentativaReconciliacao.findUniqueOrThrow({
              where: { id: attempt.id },
            });
            if (stored.resultado && stored.resultado !== "INCERTA")
              return present(stored);
            if (resultado === "CONCLUIDA") {
              if (!correcao) throw new ReconciliacaoError("CONFLITO");
              await this.validate(tx, op, attempt.versao, attempt.acao);
              await this.correct(tx, op, attempt, correcao);
            } else {
              await this.block(tx, op);
              if (correcao?.tipo === "PROVA_EMAIL" && op.origem === "EMAIL")
                await tx.alteracaoEmailUsuario.update({
                  where: { id },
                  data: { authEscritaIncerta: false },
                });
              if (resultado === "FALHA" && op.origem === "EMAIL")
                await tx.alteracaoEmailUsuario.update({
                  where: { id },
                  data: { authEscritaIncerta: false },
                });
              if (
                resultado === "FALHA" &&
                attempt.etapa === "CRIACAO" &&
                op.origem === "SUBSTITUICAO"
              )
                await tx.substituicaoAdmin.update({
                  where: { id },
                  data: { criacaoIncerta: false },
                });
            }
            if (stored.resultado === resultado) return present(stored);
            const next = present(
              await tx.tentativaReconciliacao.update({
                where: { id: attempt.id },
                data: { resultado },
              }),
            );
            await this.audit(
              tx,
              next,
              resultado === "CONCLUIDA" ? "RESOLUCAO" : "FALHA",
            );
            await this.historyResult(tx, op, next);
            if (resultado === "CONCLUIDA") await this.resolve(tx, op, attempt);
            return next;
          });
          createAdminLogger("reconciliacao.execute", saved.requestId).log(
            saved.resultado === "CONCLUIDA" ? "INFO" : "WARN",
            saved.resultado === "CONCLUIDA" ? "completed" : "failed",
          );
          return saved;
        },
        detect: () =>
          transaction(async (tx, op) => {
            await this.block(tx, op);
            await this.occurrence(tx, op, id, actorId, randomUUID());
          }),
      };
      try {
        return await work(ctx);
      } finally {
        if (origem === "SUBSTITUICAO")
          await this.transaction(async (tx) => {
            await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended('admin.transfer', 0))`;
            await tx.substituicaoAdmin.updateMany({
              where: { id, execucaoId: execution },
              data: { execucaoId: null, reservaAte: null },
            });
          });
      }
    };
    if (origem === "SUBSTITUICAO") return run();
    const op = await this.db.alteracaoEmailUsuario.findUnique({
      where: { id },
      select: { usuarioId: true },
    });
    if (!op) throw new ReconciliacaoError("NAO_ENCONTRADO");
    return new PrismaUsuarioEmailRepository(this.db).withLock(
      op.usuarioId,
      run,
    );
  }

  private async validate(
    tx: Prisma.TransactionClient,
    op: Operacao,
    versao: number,
    acao: Tentativa["acao"],
  ) {
    if (op.origem === "EMAIL") {
      const { usuario: u, registro: r } = op;
      if (
        u.versao !== versao ||
        u.authUserId !== r.authUserId ||
        u.tipoUsuario !== "REGULAR" ||
        ![r.emailAnterior, r.emailNovo].includes(u.email) ||
        !["PREPARADA", "COMPENSANDO", "INCONSISTENTE"].includes(r.status)
      )
        throw new ReconciliacaoError("CONFLITO");
      const email = acao === "RESTAURAR_EMAIL" ? r.emailAnterior : r.emailNovo;
      const [user, reserved, transfer, signup] = await Promise.all([
        tx.usuario.findFirst({
          where: {
            id: { not: u.id },
            email: { equals: email, mode: "insensitive" },
          },
        }),
        tx.alteracaoEmailUsuario.findFirst({
          where: {
            id: { not: r.id },
            emailNovo: email,
            status: { in: ["PREPARADA", "COMPENSANDO", "INCONSISTENTE"] },
          },
        }),
        tx.substituicaoAdmin.findFirst({
          where: { email, status: { in: [...OPEN_TRANSFER] } },
        }),
        tx.cadastroPendente.findFirst({ where: { email, status: "PENDENTE" } }),
      ]);
      if (user || reserved || transfer || signup)
        throw new ReconciliacaoError("CONFLITO");
    } else if (
      op.registro.versao !== versao ||
      !OPEN_TRANSFER.includes(
        op.registro.status as (typeof OPEN_TRANSFER)[number],
      )
    )
      throw new ReconciliacaoError("CONFLITO");
  }
  private async block(tx: Prisma.TransactionClient, op: Operacao) {
    if (op.origem === "EMAIL") {
      await tx.usuario.update({
        where: { id: op.registro.usuarioId },
        data: { bloqueioTecnicoEmail: true },
      });
      await tx.alteracaoEmailUsuario.update({
        where: { id: op.registro.id },
        data: { status: "INCONSISTENTE" },
      });
    } else {
      await tx.substituicaoAdmin.update({
        where: { id: op.registro.id },
        data: { inconsistente: true, bloqueioReconciliacao: true },
      });
    }
  }
  private async occurrence(
    tx: Prisma.TransactionClient,
    op: Operacao,
    eventoId: string,
    actorId: string,
    requestId: string,
  ) {
    await this.pendencias.registrarOcorrencia(
      {
        ...identity(op),
        eventoId,
        prioridade: "CRITICA",
        ocorridoEm: op.registro.createdAt,
        descricao:
          "Operação de identidade exige conferência de Auth e banco. Use a reconciliação na central; resolver o atendimento manualmente não libera o acesso.",
      },
      { actorId, requestId },
      new PrismaPendenciaTransaction(tx),
    );
  }
  private audit(
    tx: Prisma.TransactionClient,
    t: Tentativa,
    action: "CRIACAO" | "ATUALIZACAO" | "RESOLUCAO" | "FALHA",
  ) {
    return writeAdminAudit(tx, {
      entity: "RECONCILIACAO",
      entityId: t.id,
      actorId: t.executorId,
      requestId: t.requestId,
      action,
      version: t.versao,
      severity: "ALTA",
      after: {
        origem: t.origem,
        operacaoId: t.operacaoId,
        acao: t.acao,
        etapa: t.etapa,
        resultado: t.resultado,
      },
    });
  }
  private async correct(
    tx: Prisma.TransactionClient,
    op: Operacao,
    attempt: Tentativa,
    correction: Correcao,
  ) {
    if (op.origem === "EMAIL" && correction.tipo === "EMAIL") {
      const complete = attempt.acao === "CONCLUIR_EMAIL";
      await tx.usuario.update({
        where: { id: op.usuario.id },
        data: {
          email: correction.email,
          bloqueioTecnicoEmail: false,
          versao: { increment: 1 },
        },
      });
      if (complete)
        await tx.sessaoAplicacao.deleteMany({
          where: { usuarioId: op.usuario.id },
        });
      await tx.alteracaoEmailUsuario.update({
        where: { id: op.registro.id },
        data: {
          status: complete ? "CONCLUIDA" : "COMPENSADA",
          authEscritaIncerta: false,
        },
      });
    } else if (
      op.origem === "SUBSTITUICAO" &&
      (correction.tipo === "IDENTIDADE" || correction.tipo === "LIMPEZA")
    ) {
      const r = op.registro;
      if (correction.tipo === "LIMPEZA") {
        await tx.sessaoCandidaturaAdmin.deleteMany({
          where: { operacaoId: r.id },
        });
        await tx.substituicaoAdmin.update({
          where: { id: r.id },
          data: {
            status:
              r.status === "EXPIRANDO" || new Date() >= r.expiraEm
                ? "EXPIRADA"
                : "CANCELADA",
            senhaHmac: null,
            senhaDefinidaEm: null,
            senhaIncerta: false,
            criacaoIncerta: false,
            inconsistente: false,
            bloqueioReconciliacao: false,
            versao: { increment: 1 },
          },
        });
      } else {
        if (
          new Date() >= r.expiraEm ||
          ["CANCELANDO", "EXPIRANDO"].includes(r.status)
        )
          throw new ReconciliacaoError("CONFLITO");
        await tx.substituicaoAdmin.update({
          where: { id: r.id },
          data: {
            identidadeConfirmada: true,
            criacaoIncerta: false,
            inconsistente: false,
            bloqueioReconciliacao: false,
            ...(correction.senhaConfirmada
              ? { senhaIncerta: false, senhaDefinidaEm: new Date() }
              : {}),
            versao: { increment: 1 },
          },
        });
      }
    } else throw new ReconciliacaoError("CONFLITO");
  }
  private async resolve(
    tx: Prisma.TransactionClient,
    op: Operacao,
    attempt: Tentativa,
  ) {
    const ptx = new PrismaPendenciaTransaction(tx),
      key = identity(op);
    await ptx.acquireLock(
      `grupo:${JSON.stringify([key.modulo, key.tipo, key.origem, key.alvo])}`,
    );
    const current = await ptx.findLatest(key);
    if (!current || ["RESOLVIDA", "CANCELADA"].includes(current.status)) return;
    const after = await ptx.update(current.id, {
      status: "RESOLVIDA",
      descricaoResolucao:
        "Consistência confirmada pela reconciliação de Auth e banco.",
    });
    const change = {
      before: current,
      after,
      action: "RESOLUCAO" as const,
      actorId: attempt.executorId,
      requestId: attempt.requestId,
    };
    await ptx.createHistory(change);
    await ptx.createAudit(change);
  }
  private async historyResult(
    tx: Prisma.TransactionClient,
    op: Operacao,
    attempt: Tentativa,
  ) {
    const ptx = new PrismaPendenciaTransaction(tx),
      key = identity(op);
    await ptx.acquireLock(
      `grupo:${JSON.stringify([key.modulo, key.tipo, key.origem, key.alvo])}`,
    );
    const current = await ptx.findLatest(key);
    if (!current) return;
    const after = await ptx.update(current.id, {});
    await ptx.createHistory({
      before: current,
      after,
      action: "COMENTARIO",
      actorId: attempt.executorId,
      requestId: attempt.requestId,
      conteudo: `Reconciliação ${attempt.id}: ${attempt.resultado}.`,
    });
  }
}
