import {
  type Cliente,
  Prisma,
  type PrismaClient,
} from "@/generated/prisma/client";

import type { ClienteListInput } from "./clientes.schemas";

export type ClienteRecord = Cliente;

export type ClienteListResult = {
  items: ClienteRecord[];
  total: number;
};

export interface ClienteTransaction {
  acquireLocks(keys: string[]): Promise<void>;
  findById(id: string): Promise<ClienteRecord | null>;
  findByNormalizedName(
    normalizedName: string,
    excludeId?: string,
  ): Promise<ClienteRecord | null>;
  create(input: {
    nome: string;
    nomeNormalizado: string;
  }): Promise<ClienteRecord>;
  update(input: {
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
    nome: string;
    nomeNormalizado: string;
  }): Promise<ClienteRecord> {
    return this.transaction.cliente.create({ data: input });
  }

  async update(input: {
    id: string;
    versao: number;
    nome?: string;
    nomeNormalizado?: string;
    ativo?: boolean;
  }): Promise<ClienteRecord | null> {
    const updated = await this.transaction.cliente.updateMany({
      where: { id: input.id, versao: input.versao },
      data: {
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
      data: {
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
      },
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
    return this.prisma.$transaction(
      (transaction) => operation(new PrismaClienteTransaction(transaction)),
      { maxWait: 5_000, timeout: 15_000 },
    );
  }
}
