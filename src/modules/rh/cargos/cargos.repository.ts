import { attributedAudit } from "@/core/audit/audit-attribution.server";
import {
  type Cargo,
  type CategoriaCargo,
  Prisma,
  type PrismaClient,
} from "@/generated/prisma/client";

import type { CargoListInput } from "./cargos.schemas";

export type CargoRecord = Cargo;

export type CargoListResult = {
  items: CargoRecord[];
  total: number;
};

export interface CargoTransaction {
  acquireLocks(keys: string[]): Promise<void>;
  findById(id: string): Promise<CargoRecord | null>;
  findByNormalizedName(
    normalizedName: string,
    excludeId?: string,
  ): Promise<CargoRecord | null>;
  create(input: {
    nome: string;
    categoria: CategoriaCargo;
  }): Promise<CargoRecord>;
  update(input: {
    id: string;
    versao: number;
    nome?: string;
    categoria?: CategoriaCargo;
    ativo?: boolean;
  }): Promise<CargoRecord | null>;
  createAudit(input: {
    cargoId: string;
    action: "CRIACAO" | "ATUALIZACAO" | "INATIVACAO" | "REATIVACAO";
    usuarioId: string;
    requestId: string;
    version: number;
    previous?: Prisma.InputJsonValue;
    next?: Prisma.InputJsonValue;
    changedFields?: Prisma.InputJsonValue;
  }): Promise<void>;
}

export interface CargoRepository {
  list(input: CargoListInput & { pageSize: number }): Promise<CargoListResult>;
  findById(id: string): Promise<CargoRecord | null>;
  withTransaction<T>(
    operation: (transaction: CargoTransaction) => Promise<T>,
  ): Promise<T>;
}

type CargoPrismaClient = Pick<PrismaClient, "cargo" | "$transaction">;

class PrismaCargoTransaction implements CargoTransaction {
  constructor(private readonly transaction: Prisma.TransactionClient) {}

  async acquireLocks(keys: string[]): Promise<void> {
    for (const key of [...new Set(keys)].sort()) {
      await this.transaction.$queryRaw`
        SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))::text AS acquired
      `;
    }
  }

  findById(id: string): Promise<CargoRecord | null> {
    return this.transaction.cargo.findUnique({ where: { id } });
  }

  async findByNormalizedName(
    normalizedName: string,
    excludeId?: string,
  ): Promise<CargoRecord | null> {
    const records = await this.transaction.$queryRaw<Array<{ id: string }>>`
      SELECT "id"
      FROM "cargos"
      WHERE lower(regexp_replace(btrim("nome"), '\\s+', ' ', 'g')) = ${normalizedName}
        AND (${excludeId ?? null}::uuid IS NULL OR "id" <> ${excludeId ?? null}::uuid)
      LIMIT 1
    `;

    return records[0] ? this.findById(records[0].id) : null;
  }

  create(input: {
    nome: string;
    categoria: CategoriaCargo;
  }): Promise<CargoRecord> {
    return this.transaction.cargo.create({ data: input });
  }

  async update(input: {
    id: string;
    versao: number;
    nome?: string;
    categoria?: CategoriaCargo;
    ativo?: boolean;
  }): Promise<CargoRecord | null> {
    const updated = await this.transaction.cargo.updateMany({
      where: { id: input.id, versao: input.versao },
      data: {
        nome: input.nome,
        categoria: input.categoria,
        ativo: input.ativo,
        versao: { increment: 1 },
      },
    });

    return updated.count === 1 ? this.findById(input.id) : null;
  }

  async createAudit(input: {
    cargoId: string;
    action: "CRIACAO" | "ATUALIZACAO" | "INATIVACAO" | "REATIVACAO";
    usuarioId: string;
    requestId: string;
    version: number;
    previous?: Prisma.InputJsonValue;
    next?: Prisma.InputJsonValue;
    changedFields?: Prisma.InputJsonValue;
  }): Promise<void> {
    await this.transaction.auditoria.create({
      data: await attributedAudit({
        modulo: "RH",
        entidade: "CARGO",
        entidadeId: input.cargoId,
        acao: input.action,
        dadosAnteriores: input.previous,
        dadosNovos: input.next,
        camposAlterados: input.changedFields,
        usuarioId: input.usuarioId,
        requestId: input.requestId,
        versaoEntidade: input.version,
      }),
    });
  }
}

export class PrismaCargoRepository implements CargoRepository {
  constructor(private readonly prisma: CargoPrismaClient) {}

  async list(
    input: CargoListInput & { pageSize: number },
  ): Promise<CargoListResult> {
    const where: Prisma.CargoWhereInput = {
      ...(input.busca
        ? { nome: { contains: input.busca, mode: "insensitive" } }
        : {}),
      ...(input.status === "ATIVO"
        ? { ativo: true }
        : input.status === "INATIVO"
          ? { ativo: false }
          : {}),
    };
    const skip = (input.pagina - 1) * input.pageSize;
    const [items, total] = await Promise.all([
      this.prisma.cargo.findMany({
        where,
        orderBy: [{ nome: "asc" }, { id: "asc" }],
        skip,
        take: input.pageSize,
      }),
      this.prisma.cargo.count({ where }),
    ]);

    return { items, total };
  }

  findById(id: string): Promise<CargoRecord | null> {
    return this.prisma.cargo.findUnique({ where: { id } });
  }

  async withTransaction<T>(
    operation: (transaction: CargoTransaction) => Promise<T>,
  ): Promise<T> {
    return this.prisma.$transaction(
      (transaction) => operation(new PrismaCargoTransaction(transaction)),
      { maxWait: 5_000, timeout: 15_000 },
    );
  }
}
