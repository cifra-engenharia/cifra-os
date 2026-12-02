import { attributedAudit } from "@/core/audit/audit-attribution.server";
import {
  type Cliente,
  Prisma,
  type PrismaClient,
} from "@/generated/prisma/client";

import type { ClienteListInput } from "./clientes.schemas";
import { ClienteError } from "./clientes.errors";

export type ClienteRecord = Cliente;

export type ClienteListResult = {
  items: ClienteRecord[];
  total: number;
};

export interface ClienteTransaction {
  findByCnpj(cnpj: string, excludeId?: string): Promise<ClienteRecord | null>;
  acquireLocks(keys: string[]): Promise<void>;
  findById(id: string): Promise<ClienteRecord | null>;
  findByNormalizedName(
    normalizedName: string,
    excludeId?: string,
  ): Promise<ClienteRecord | null>;
  create(input: {
    cnpj: string;
    nome: string;
    nomeNormalizado: string;
  }): Promise<ClienteRecord>;
  update(input: {
    cnpj?: string | null;
    id: string;
    versao: number;
    nome?: string;
    nomeNormalizado?: string;
    ativo?: boolean;
  }): Promise<ClienteRecord | null>;
  createAudit(input: {
    clienteId: string;
    action: "CRIACAO" | "ATUALIZACAO" | "INATIVACAO" | "REATIVACAO";
    usuarioId: string;
    requestId: string;
    version: number;
    previous?: Prisma.InputJsonValue;
    next?: Prisma.InputJsonValue;
    changedFields?: Prisma.InputJsonValue;
  }): Promise<void>;
}

export interface ClienteRepository {
  list(
    input: ClienteListInput & { pageSize: number },
  ): Promise<ClienteListResult>;
  findById(id: string): Promise<ClienteRecord | null>;
  withTransaction<T>(
    operation: (transaction: ClienteTransaction) => Promise<T>,
  ): Promise<T>;
}

type ClientePrismaClient = Pick<PrismaClient, "cliente" | "$transaction">;

class PrismaClienteTransaction implements ClienteTransaction {
  constructor(private readonly transaction: Prisma.TransactionClient) {}

  findByCnpj(cnpj: string, excludeId?: string): Promise<ClienteRecord | null> {
    return this.transaction.cliente.findFirst({
      where: { cnpj, ...(excludeId ? { id: { not: excludeId } } : {}) },
    });
  }

  async acquireLocks(keys: string[]): Promise<void> {
    for (const key of [...new Set(keys)].sort()) {
      await this.transaction.$queryRaw`
        SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))::text AS acquired
      `;
    }
  }

  findById(id: string): Promise<ClienteRecord | null> {
    return this.transaction.cliente.findUnique({ where: { id } });
  }

  findByNormalizedName(
    normalizedName: string,
    excludeId?: string,
  ): Promise<ClienteRecord | null> {
    return this.transaction.cliente.findFirst({
      where: {
        nomeNormalizado: normalizedName,
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
    });
  }

  create(input: {
    cnpj: string;
    nome: string;
    nomeNormalizado: string;
  }): Promise<ClienteRecord> {
    return this.transaction.cliente.create({ data: input });
  }

  async update(input: {
    cnpj?: string | null;
    id: string;
    versao: number;
    nome?: string;
    nomeNormalizado?: string;
    ativo?: boolean;
  }): Promise<ClienteRecord | null> {
    const updated = await this.transaction.cliente.updateMany({
      where: { id: input.id, versao: input.versao },
      data: {
        cnpj: input.cnpj,
        nome: input.nome,
        nomeNormalizado: input.nomeNormalizado,
        ativo: input.ativo,
        versao: { increment: 1 },
      },
    });

    return updated.count === 1 ? this.findById(input.id) : null;
  }

  async createAudit(input: {
    clienteId: string;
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
        modulo: "LICITACOES",
        entidade: "CLIENTE",
        entidadeId: input.clienteId,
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

export class PrismaClienteRepository implements ClienteRepository {
  constructor(private readonly prisma: ClientePrismaClient) {}

  async list(
    input: ClienteListInput & { pageSize: number },
  ): Promise<ClienteListResult> {
    const where: Prisma.ClienteWhereInput = {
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
      this.prisma.cliente.findMany({
        where,
        orderBy: [{ nome: "asc" }, { id: "asc" }],
        skip,
        take: input.pageSize,
      }),
      this.prisma.cliente.count({ where }),
    ]);

    return { items, total };
  }

  findById(id: string): Promise<ClienteRecord | null> {
    return this.prisma.cliente.findUnique({ where: { id } });
  }

  async withTransaction<T>(
    operation: (transaction: ClienteTransaction) => Promise<T>,
  ): Promise<T> {
    try {
      return await this.prisma.$transaction(
        (transaction) => operation(new PrismaClienteTransaction(transaction)),
        { maxWait: 5_000, timeout: 15_000 },
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        // Prisma's PostgreSQL adapter reports the fields inside the cause.
        const adapterError = error.meta?.driverAdapterError as
          { cause?: { constraint?: { fields?: unknown } } } | undefined;
        const target =
          error.meta?.target ?? adapterError?.cause?.constraint?.fields;
        if (Array.isArray(target) && target.includes("cnpj"))
          throw new ClienteError("CLIENTE_CNPJ_DUPLICADO");
      }
      throw error;
    }
  }
}
