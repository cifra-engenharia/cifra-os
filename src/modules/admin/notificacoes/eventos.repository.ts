import "server-only";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { writeAdminAudit } from "@/core/audit/admin-audit";
import {
  CONFIGURACOES_CATALOGO,
  NOTIFICACOES_RH_EMAILS,
} from "../configuracoes/configuracoes.catalog";
import {
  PrismaNotificacaoRepository,
  PrismaNotificacaoTransaction,
} from "./notificacoes.repository";
import { NotificacaoService } from "./notificacoes.service";
import {
  PrismaPendenciaRepository,
  PrismaPendenciaTransaction,
} from "../pendencias/pendencias.repository";
import { PendenciaService } from "../pendencias/pendencias.service";
import type { EventoContext, EventoNotificacaoInput } from "./eventos.service";
import { EventoNotificacaoError } from "./eventos.service";
import { politicaRetry } from "./entregas.config";
import { atribuirPerfis } from "@/modules/gti/navigation";

export const gestoresDePerfis = {
  status: "ATIVO",
  bloqueioTecnicoEmail: false,
  trocaSenhaObrigatoria: false,
  OR: [
    { tipoUsuario: "ADMIN", funcionarioId: null },
    {
      tipoUsuario: "REGULAR",
      perfis: {
        some: {
          perfil: {
            ativo: true,
            permissoes: { some: { permissao: { codigo: atribuirPerfis } } },
          },
        },
      },
    },
  ],
} satisfies Prisma.UsuarioWhereInput;

const include = { destinatarios: { orderBy: { id: "asc" as const } } };
export type EventoNotificacaoRecord = Prisma.EventoNotificacaoGetPayload<{
  include: typeof include;
}>;
type EventoCreate = Omit<
  Prisma.EventoNotificacaoUncheckedCreateInput,
  "destinatarios" | "createdAt"
>;
export type DestinatarioEventoInput = {
  canal: "ERP" | "EMAIL";
  usuarioId: string | null;
  email: string | null;
  notificacaoId: string | null;
};
type AvisoInput = {
  destinatarioId: string;
  titulo: string;
  conteudo: string;
  criticidade: "ALTA";
};
export interface EventoNotificacaoTransaction {
  acquireLock(id: string): Promise<void>;
  findById(id: string): Promise<EventoNotificacaoRecord | null>;
  findAdmin(id?: string): Promise<{ id: string; email: string } | null>;
  isActiveUser(id: string): Promise<boolean>;
  readRhEmails(): Promise<string[]>;
  criarAviso(
    input: AvisoInput,
    context: EventoContext,
  ): Promise<{ id: string }>;
  criarPendencia(
    input: EventoNotificacaoInput,
    adminId: string,
    descricao: string,
    context: EventoContext,
  ): Promise<{ id: string }>;
  create(
    input: EventoCreate,
    recipients: DestinatarioEventoInput[],
  ): Promise<EventoNotificacaoRecord>;
  audit(record: EventoNotificacaoRecord, context: EventoContext): Promise<void>;
  criarEntregas(record: EventoNotificacaoRecord): Promise<void>;
}
export interface EventoNotificacaoRepository {
  withTransaction<T>(
    operation: (tx: EventoNotificacaoTransaction) => Promise<T>,
  ): Promise<T>;
  findById(id: string): Promise<EventoNotificacaoRecord | null>;
}
export class PrismaEventoNotificacaoTransaction implements EventoNotificacaoTransaction {
  constructor(
    private readonly tx: Prisma.TransactionClient,
    private readonly avisos: NotificacaoService,
    private readonly pendencias: PendenciaService,
  ) {}
  async acquireLock(id: string) {
    await this.tx
      .$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`admin:evento-notificacao:${id}`}, 0))::text AS acquired`;
  }
  findById(id: string) {
    return this.tx.eventoNotificacao.findUnique({ where: { id }, include });
  }
  findAdmin(id?: string) {
    return this.tx.usuario.findFirst({
      where: {
        id,
        tipoUsuario: "ADMIN",
        status: "ATIVO",
        bloqueioTecnicoEmail: false,
      },
      select: { id: true, email: true },
    });
  }
  buscarCadastro(id: string) {
    return this.tx.usuario.findUniqueOrThrow({
      where: { id },
      select: {
        nome: true,
        email: true,
        funcionario: { select: { nome: true } },
      },
    });
  }
  listarGestores() {
    return this.tx.usuario.findMany({
      where: gestoresDePerfis,
      select: { id: true, email: true },
    });
  }
  async isActiveUser(id: string) {
    return !!(await this.tx.usuario.findFirst({
      where: { id, status: "ATIVO", tipoUsuario: "REGULAR" },
      select: { id: true },
    }));
  }
  async readRhEmails() {
    const config = await this.tx.configuracao.findUnique({
      where: { chave: NOTIFICACOES_RH_EMAILS },
    });
    try {
      const value = CONFIGURACOES_CATALOGO.parse(
        NOTIFICACOES_RH_EMAILS,
        config?.valor ?? "",
      ) as string;
      return value ? value.split("\n") : [];
    } catch {
      throw new EventoNotificacaoError("EVENTO_CONFIGURACAO_INVALIDA");
    }
  }
  criarAviso(input: AvisoInput, context: EventoContext) {
    return this.avisos.criar(
      input,
      context,
      new PrismaNotificacaoTransaction(this.tx),
    );
  }
  criarPendencia(
    input: EventoNotificacaoInput,
    adminId: string,
    descricao: string,
    context: EventoContext,
  ) {
    return this.pendencias.registrarOcorrencia(
      {
        modulo: "RH",
        tipo: "VINCULO_ENCERRADO_USUARIO_ATIVO",
        origem: "EVENTO_NOTIFICACAO",
        alvo: input.alvoId,
        eventoId: input.eventoId,
        ocorridoEm: input.ocorridoEm,
        prioridade: "ALTA",
        descricao,
        responsavelId: adminId,
      },
      context,
      new PrismaPendenciaTransaction(this.tx),
    );
  }
  create(input: EventoCreate, recipients: DestinatarioEventoInput[]) {
    return this.tx.eventoNotificacao.create({
      data: { ...input, destinatarios: { create: recipients } },
      include,
    });
  }
  async criarEntregas(record: EventoNotificacaoRecord) {
    const recipients = record.destinatarios.filter(
      (item) => item.canal === "EMAIL",
    );
    if (!recipients.length) return;
    const policy = politicaRetry();
    await this.tx.entregaNotificacao.createMany({
      data: recipients.map((item) => ({
        destinatarioId: item.id,
        ...policy,
      })),
    });
  }
  audit(record: EventoNotificacaoRecord, context: EventoContext) {
    return writeAdminAudit(this.tx, {
      entity: "EVENTO_NOTIFICACAO",
      entityId: record.id,
      action: "CRIACAO",
      ...context,
      after: {
        tipo: record.tipo,
        usuarioId: record.alvoId,
        politicaVersao: record.politicaVersao,
        situacaoConfiguracao: record.situacaoConfiguracao,
        pendenciaId: record.pendenciaId,
      },
      changedFields: [
        "tipo",
        "usuarioId",
        "politicaVersao",
        "situacaoConfiguracao",
        "pendenciaId",
      ],
      severity: "ALTA",
    });
  }
}
export class PrismaEventoNotificacaoRepository implements EventoNotificacaoRepository {
  constructor(private readonly prisma: PrismaClient) {}
  findById(id: string) {
    return this.prisma.eventoNotificacao.findUnique({ where: { id }, include });
  }
  transaction(tx: Prisma.TransactionClient) {
    // Internal producer methods do not invoke session authorizers. These fail closed
    // if a consumer method is accidentally called from this internal composition.
    const unauthorized = async (): Promise<never> => {
      throw new Error("Operação interna indisponível.");
    };
    const avisos = new NotificacaoService(
      new PrismaNotificacaoRepository(this.prisma),
      unauthorized,
    );
    const pendencias = new PendenciaService(
      new PrismaPendenciaRepository(this.prisma),
      unauthorized,
    );
    return new PrismaEventoNotificacaoTransaction(tx, avisos, pendencias);
  }
  withTransaction<T>(
    operation: (tx: EventoNotificacaoTransaction) => Promise<T>,
  ) {
    return this.prisma.$transaction((tx) => operation(this.transaction(tx)), {
      isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
      maxWait: 10000,
      timeout: 30000,
    });
  }
}
