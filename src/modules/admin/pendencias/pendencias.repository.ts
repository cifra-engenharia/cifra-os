import "server-only";
import { attributedAudit } from "@/core/audit/audit-attribution.server";

import {
  Prisma,
  type PrismaClient,
  type PendenciaAdministrativa,
  type HistoricoPendenciaAdministrativa,
} from "@/generated/prisma/client";
import { writeAdminAudit } from "@/core/audit/admin-audit";
import type { PendenciaListInput } from "./pendencias.schemas";

const responsibleSelect = {
  id: true,
  email: true,
  funcionario: { select: { nome: true } },
} satisfies Prisma.UsuarioSelect;
const responsibleWhere = {
  status: "ATIVO",
  OR: [
    { tipoUsuario: "ADMIN" },
    {
      perfis: {
        some: {
          perfil: {
            ativo: true,
            permissoes: {
              some: { permissao: { codigo: "admin.pendencias.resolver" } },
            },
          },
        },
      },
    },
  ],
} satisfies Prisma.UsuarioWhereInput;
function presentResponsible(
  user: Prisma.UsuarioGetPayload<{ select: typeof responsibleSelect }>,
) {
  return { id: user.id, nome: user.funcionario?.nome ?? user.email };
}
const detailInclude = {
  responsavel: { select: responsibleSelect },
  seguinte: { select: { id: true } },
  historico: {
    orderBy: { versao: "asc" },
    include: { usuario: { select: responsibleSelect } },
  },
} satisfies Prisma.PendenciaAdministrativaInclude;
export type PendenciaDetail = Prisma.PendenciaAdministrativaGetPayload<{
  include: typeof detailInclude;
}>;

export type PendenciaRecord = PendenciaAdministrativa;
export type PendenciaIdentity = Pick<
  PendenciaRecord,
  "modulo" | "tipo" | "origem" | "alvo"
>;
export type PendenciaChanges = Partial<
  Pick<
    PendenciaRecord,
    | "status"
    | "prioridade"
    | "descricao"
    | "primeiraOcorrenciaEm"
    | "ultimaOcorrenciaEm"
    | "contadorRecorrencia"
    | "responsavelId"
    | "descricaoResolucao"
  >
>;
type CreatePendencia = Omit<
  PendenciaRecord,
  "id" | "versao" | "createdAt" | "updatedAt" | "descricaoResolucao"
> & { descricaoResolucao?: string | null };
export type PendenciaMutation = {
  before: PendenciaRecord | null;
  after: PendenciaRecord;
  action:
    | "CRIACAO"
    | "RECORRENCIA"
    | "ATUALIZACAO"
    | "ATRIBUICAO"
    | "COMENTARIO"
    | "RESOLUCAO"
    | "REABERTURA";
  conteudo?: string;
  actorId: string | null;
  requestId: string;
  eventoId?: string;
  ocorridoEm?: Date;
  descricaoOcorrencia?: string;
};

export interface PendenciaTransaction {
  findSuccessor(id: string): Promise<{ id: string } | null>;
  eligibleResponsible(id: string): Promise<boolean>;
  acquireLock(key: string): Promise<void>;
  findEvent(eventoId: string): Promise<PendenciaRecord | null>;
  findLatest(identity: PendenciaIdentity): Promise<PendenciaRecord | null>;
  findById(id: string): Promise<PendenciaRecord | null>;
  create(data: CreatePendencia): Promise<PendenciaRecord>;
  update(id: string, data: PendenciaChanges): Promise<PendenciaRecord>;
  createHistory(input: PendenciaMutation): Promise<void>;
  createAudit(input: PendenciaMutation): Promise<void>;
}

export interface PendenciaRepository {
  list(
    input: PendenciaListInput & { pageSize: number },
  ): Promise<{ items: PendenciaRecord[]; total: number }>;
  references(): Promise<{
    modulos: string[];
    responsaveis: Array<{ id: string; nome: string }>;
  }>;
  eligibleResponsibles(): Promise<Array<{ id: string; nome: string }>>;
  findDetail(id: string): Promise<PendenciaDetail | null>;
  findById(id: string): Promise<PendenciaRecord | null>;
  findHistory(id: string): Promise<HistoricoPendenciaAdministrativa[]>;
  withTransaction<T>(
    operation: (tx: PendenciaTransaction) => Promise<T>,
  ): Promise<T>;
}

function auditSnapshot(record: PendenciaRecord) {
  return {
    status: record.status,
    prioridade: record.prioridade,
    responsavelId: record.responsavelId,
    anteriorId: record.anteriorId,
    primeiraOcorrenciaEm: record.primeiraOcorrenciaEm?.toISOString() ?? null,
    ultimaOcorrenciaEm: record.ultimaOcorrenciaEm?.toISOString() ?? null,
    contadorRecorrencia: record.contadorRecorrencia,
  };
}

function historySnapshot(record: PendenciaRecord) {
  return {
    ...auditSnapshot(record),
    descricao: record.descricao,
    descricaoResolucao: record.descricaoResolucao,
  };
}

export class PrismaPendenciaTransaction implements PendenciaTransaction {
  constructor(private readonly tx: Prisma.TransactionClient) {}

  findSuccessor(id: string) {
    return this.tx.pendenciaAdministrativa.findUnique({
      where: { anteriorId: id },
      select: { id: true },
    });
  }

  async eligibleResponsible(id: string) {
    return (
      (await this.tx.usuario.count({ where: { ...responsibleWhere, id } })) ===
      1
    );
  }

  async acquireLock(key: string) {
    await this.tx
      .$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`admin.pendencias:${key}`}, 0))::text`;
  }

  async findEvent(eventoId: string) {
    const event = await this.tx.historicoPendenciaAdministrativa.findUnique({
      where: { eventoId },
      include: { pendencia: true },
    });
    return event?.pendencia ?? null;
  }

  findLatest(identity: PendenciaIdentity) {
    // A terminal record remains the chain's head until a new event creates its
    // successor. Do not order by timestamps: concurrent transactions may tie.
    return this.tx.pendenciaAdministrativa.findFirst({
      where: { ...identity, seguinte: { is: null } },
    });
  }

  findById(id: string) {
    return this.tx.pendenciaAdministrativa.findUnique({ where: { id } });
  }

  create(data: CreatePendencia) {
    return this.tx.pendenciaAdministrativa.create({ data });
  }

  update(id: string, data: PendenciaChanges) {
    return this.tx.pendenciaAdministrativa.update({
      where: { id },
      data: { ...data, versao: { increment: 1 } },
    });
  }

  async createHistory(input: PendenciaMutation) {
    const attribution = await attributedAudit({ usuarioId: input.actorId });
    await this.tx.historicoPendenciaAdministrativa.create({
      data: {
        pendenciaId: input.after.id,
        acao: input.action,
        eventoId: input.eventoId,
        ocorridoEm: input.ocorridoEm,
        descricaoOcorrencia: input.descricaoOcorrencia,
        conteudo: input.conteudo,
        autorId: attribution.usuarioId,
        ...attribution,
        dadosAnteriores: input.before
          ? historySnapshot(input.before)
          : Prisma.DbNull,
        dadosNovos: historySnapshot(input.after),
        requestId: input.requestId,
        versao: input.after.versao,
      },
    });
  }

  async createAudit(input: PendenciaMutation) {
    const before = input.before ? auditSnapshot(input.before) : null;
    const after = auditSnapshot(input.after);
    await writeAdminAudit(this.tx, {
      entity: "PENDENCIA_ADMINISTRATIVA",
      entityId: input.after.id,
      action: input.action === "RECORRENCIA" ? "ATUALIZACAO" : input.action,
      actorId: input.actorId,
      requestId: input.requestId,
      before,
      after,
      changedFields: Object.keys(after).filter(
        (key) =>
          !before ||
          before[key as keyof typeof before] !==
            after[key as keyof typeof after],
      ),
      version: input.after.versao,
      severity: input.after.prioridade === "CRITICA" ? "ALTA" : "NORMAL",
    });
  }
}

export class PrismaPendenciaRepository implements PendenciaRepository {
  constructor(
    private readonly client: Pick<
      PrismaClient,
      | "pendenciaAdministrativa"
      | "historicoPendenciaAdministrativa"
      | "$transaction"
      | "usuario"
    >,
  ) {}

  async list(input: PendenciaListInput & { pageSize: number }) {
    const where: Prisma.PendenciaAdministrativaWhereInput = {
      status: input.status,
      prioridade: input.prioridade,
      modulo: input.modulo,
      responsavelId:
        input.responsavelId === "SEM_RESPONSAVEL" ? null : input.responsavelId,
    };
    const [items, total] = await Promise.all([
      this.client.pendenciaAdministrativa.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (input.pagina - 1) * input.pageSize,
        take: input.pageSize,
      }),
      this.client.pendenciaAdministrativa.count({ where }),
    ]);
    return { items, total };
  }

  async references() {
    const [modules, assigned] = await Promise.all([
      this.client.pendenciaAdministrativa.findMany({
        distinct: ["modulo"],
        select: { modulo: true },
        orderBy: { modulo: "asc" },
      }),
      this.client.usuario.findMany({
        where: { pendenciasResponsavel: { some: {} } },
        select: responsibleSelect,
        orderBy: { email: "asc" },
      }),
    ]);
    return {
      modulos: modules.map((item) => item.modulo),
      responsaveis: assigned.map(presentResponsible),
    };
  }

  async eligibleResponsibles() {
    const users = await this.client.usuario.findMany({
      where: responsibleWhere,
      select: responsibleSelect,
      orderBy: { email: "asc" },
    });
    return users.map(presentResponsible);
  }

  findDetail(id: string) {
    return this.client.pendenciaAdministrativa.findUnique({
      where: { id },
      include: detailInclude,
    });
  }

  findById(id: string) {
    return this.client.pendenciaAdministrativa.findUnique({ where: { id } });
  }

  findHistory(id: string) {
    return this.client.historicoPendenciaAdministrativa.findMany({
      where: { pendenciaId: id },
      orderBy: { versao: "asc" },
    });
  }

  withTransaction<T>(
    operation: (tx: PendenciaTransaction) => Promise<T>,
  ): Promise<T> {
    return this.client.$transaction(
      (tx) => operation(new PrismaPendenciaTransaction(tx)),
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        maxWait: 10_000,
        timeout: 30_000,
      },
    );
  }
}
