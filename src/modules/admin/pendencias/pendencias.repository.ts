import "server-only";

import {
  Prisma,
  type PrismaClient,
  type PendenciaAdministrativa,
  type HistoricoPendenciaAdministrativa,
} from "@/generated/prisma/client";
import { writeAdminAudit } from "@/core/audit/admin-audit";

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
  >
>;
type CreatePendencia = Omit<
  PendenciaRecord,
  "id" | "versao" | "createdAt" | "updatedAt"
>;
export type PendenciaMutation = {
  before: PendenciaRecord | null;
  after: PendenciaRecord;
  action: "CRIACAO" | "RECORRENCIA" | "ATUALIZACAO";
  actorId: string | null;
  requestId: string;
  eventoId?: string;
  ocorridoEm?: Date;
  descricaoOcorrencia?: string;
};

export interface PendenciaTransaction {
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
    primeiraOcorrenciaEm: record.primeiraOcorrenciaEm.toISOString(),
    ultimaOcorrenciaEm: record.ultimaOcorrenciaEm.toISOString(),
    contadorRecorrencia: record.contadorRecorrencia,
  };
}

function historySnapshot(record: PendenciaRecord) {
  return { ...auditSnapshot(record), descricao: record.descricao };
}

class PrismaPendenciaTransaction implements PendenciaTransaction {
  constructor(private readonly tx: Prisma.TransactionClient) {}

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
    await this.tx.historicoPendenciaAdministrativa.create({
      data: {
        pendenciaId: input.after.id,
        acao: input.action,
        eventoId: input.eventoId,
        ocorridoEm: input.ocorridoEm,
        descricaoOcorrencia: input.descricaoOcorrencia,
        dadosAnteriores: input.before
          ? historySnapshot(input.before)
          : Prisma.DbNull,
        dadosNovos: historySnapshot(input.after),
        usuarioId: input.actorId,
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
    >,
  ) {}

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
