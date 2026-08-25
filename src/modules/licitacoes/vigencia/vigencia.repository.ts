import {
  type FaixaVigencia,
  Prisma,
  type PrismaClient,
  type SemaforoVigencia,
  type StatusVigencia,
} from "@/generated/prisma/client";

export type FaixaVigenciaRecord = Pick<
  FaixaVigencia,
  | "id"
  | "ordem"
  | "diasMin"
  | "diasMax"
  | "statusVigencia"
  | "semaforo"
  | "ativo"
  | "versao"
>;

export type FaixaVigenciaFields = {
  diasMin: number;
  diasMax: number | null;
  statusVigencia: StatusVigencia;
  semaforo: SemaforoVigencia;
};

export interface VigenciaTransaction {
  acquireConfigurationLock(): Promise<void>;
  list(): Promise<FaixaVigenciaRecord[]>;
  findById(id: string): Promise<FaixaVigenciaRecord | null>;
  create(
    input: FaixaVigenciaFields & { ordem: number },
  ): Promise<FaixaVigenciaRecord>;
  update(
    input: Partial<FaixaVigenciaFields> & {
      id: string;
      versao: number;
      ativo?: boolean;
    },
  ): Promise<FaixaVigenciaRecord | null>;
  reorder(
    input: Array<{ id: string; versao: number; ordem: number }>,
  ): Promise<FaixaVigenciaRecord[] | null>;
  createAudit(input: {
    faixaId: string;
    action: "CRIACAO" | "ATUALIZACAO" | "INATIVACAO";
    usuarioId: string;
    requestId: string;
    version: number;
    previous?: Prisma.InputJsonValue;
    next?: Prisma.InputJsonValue;
    changedFields?: Prisma.InputJsonValue;
  }): Promise<void>;
}

export interface VigenciaRepository {
  list(): Promise<FaixaVigenciaRecord[]>;
  withTransaction<T>(
    operation: (transaction: VigenciaTransaction) => Promise<T>,
  ): Promise<T>;
}

type VigenciaPrismaClient = Pick<
  PrismaClient,
  "faixaVigencia" | "$transaction"
>;

const faixaSelect = {
  id: true,
  ordem: true,
  diasMin: true,
  diasMax: true,
  statusVigencia: true,
  semaforo: true,
  ativo: true,
  versao: true,
} satisfies Prisma.FaixaVigenciaSelect;

const faixaOrderBy = [
  { ativo: "desc" as const },
  { ordem: "asc" as const },
  { id: "asc" as const },
];

class PrismaVigenciaTransaction implements VigenciaTransaction {
  constructor(private readonly transaction: Prisma.TransactionClient) {}

  async acquireConfigurationLock(): Promise<void> {
    await this.transaction.$queryRaw`
      SELECT pg_advisory_xact_lock(
        hashtextextended('licitacoes:configuracao-vigencia', 0)
      )::text AS acquired
    `;
  }

  list(): Promise<FaixaVigenciaRecord[]> {
    return this.transaction.faixaVigencia.findMany({
      select: faixaSelect,
      orderBy: faixaOrderBy,
    });
  }

  findById(id: string): Promise<FaixaVigenciaRecord | null> {
    return this.transaction.faixaVigencia.findUnique({
      where: { id },
      select: faixaSelect,
    });
  }

  create(
    input: FaixaVigenciaFields & { ordem: number },
  ): Promise<FaixaVigenciaRecord> {
    return this.transaction.faixaVigencia.create({
      data: input,
      select: faixaSelect,
    });
  }

  async update(
    input: Partial<FaixaVigenciaFields> & {
      id: string;
      versao: number;
      ativo?: boolean;
    },
  ): Promise<FaixaVigenciaRecord | null> {
    const updated = await this.transaction.faixaVigencia.updateMany({
      where: { id: input.id, versao: input.versao },
      data: {
        diasMin: input.diasMin,
        diasMax: input.diasMax,
        statusVigencia: input.statusVigencia,
        semaforo: input.semaforo,
        ativo: input.ativo,
        versao: { increment: 1 },
      },
    });
    return updated.count === 1 ? this.findById(input.id) : null;
  }

  async reorder(
    input: Array<{ id: string; versao: number; ordem: number }>,
  ): Promise<FaixaVigenciaRecord[] | null> {
    const offset = input.length + Math.max(...input.map((item) => item.ordem));
    await this.transaction.$executeRaw`
      UPDATE "faixas_vigencia"
      SET "ordem" = "ordem" + ${offset}
      WHERE "ativo" = true
    `;

    for (const item of input) {
      const updated = await this.transaction.faixaVigencia.updateMany({
        where: { id: item.id, versao: item.versao, ativo: true },
        data: { ordem: item.ordem, versao: { increment: 1 } },
      });
      if (updated.count !== 1) return null;
    }

    return this.transaction.faixaVigencia.findMany({
      where: { id: { in: input.map((item) => item.id) } },
      select: faixaSelect,
      orderBy: [{ ordem: "asc" }, { id: "asc" }],
    });
  }

  async createAudit(input: {
    faixaId: string;
    action: "CRIACAO" | "ATUALIZACAO" | "INATIVACAO";
    usuarioId: string;
    requestId: string;
    version: number;
    previous?: Prisma.InputJsonValue;
    next?: Prisma.InputJsonValue;
    changedFields?: Prisma.InputJsonValue;
  }): Promise<void> {
    await this.transaction.auditoria.create({
      data: {
        modulo: "LICITACOES",
        entidade: "FAIXA_VIGENCIA",
        entidadeId: input.faixaId,
        acao: input.action,
        dadosAnteriores: input.previous,
        dadosNovos: input.next,
        camposAlterados: input.changedFields,
        usuarioId: input.usuarioId,
        requestId: input.requestId,
        versaoEntidade: input.version,
      },
    });
  }
}

export class PrismaVigenciaRepository implements VigenciaRepository {
  constructor(private readonly prisma: VigenciaPrismaClient) {}

  list(): Promise<FaixaVigenciaRecord[]> {
    return this.prisma.faixaVigencia.findMany({
      select: faixaSelect,
      orderBy: faixaOrderBy,
    });
  }

  withTransaction<T>(
    operation: (transaction: VigenciaTransaction) => Promise<T>,
  ): Promise<T> {
    return this.prisma.$transaction(
      (transaction) => operation(new PrismaVigenciaTransaction(transaction)),
      { maxWait: 5_000, timeout: 15_000 },
    );
  }
}
