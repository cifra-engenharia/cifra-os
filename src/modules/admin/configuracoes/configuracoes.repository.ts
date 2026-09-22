import { Prisma, type PrismaClient } from "@/generated/prisma/client";

import type { ConfiguracaoValor } from "./configuracoes.catalog";

export type ConfiguracaoRecord = {
  id: string;
  chave: string;
  valor: ConfiguracaoValor;
  versao: number;
};

export interface ConfiguracaoTransaction {
  acquireLock(chave: string): Promise<void>;
  findByKey(chave: string): Promise<ConfiguracaoRecord | null>;
  create(input: {
    chave: string;
    valor: ConfiguracaoValor;
  }): Promise<ConfiguracaoRecord>;
  update(input: {
    chave: string;
    valor: ConfiguracaoValor;
    versao: number;
  }): Promise<ConfiguracaoRecord | null>;
  createAudit(input: {
    configuracaoId: string;
    action: "CRIACAO" | "ATUALIZACAO";
    usuarioId: string;
    requestId: string;
    version: number;
    previous: { valor: ConfiguracaoValor };
    next: { valor: ConfiguracaoValor };
    criticidade: "NORMAL" | "ALTA";
  }): Promise<void>;
}

export interface ConfiguracaoRepository {
  findManyByKeys(chaves: readonly string[]): Promise<ConfiguracaoRecord[]>;
  withTransaction<T>(
    operation: (transaction: ConfiguracaoTransaction) => Promise<T>,
  ): Promise<T>;
}

type ConfiguracaoPrismaClient = Pick<
  PrismaClient,
  "configuracao" | "$transaction"
>;

const select = {
  id: true,
  chave: true,
  valor: true,
  versao: true,
} satisfies Prisma.ConfiguracaoSelect;

function toRecord(record: {
  id: string;
  chave: string;
  valor: Prisma.JsonValue;
  versao: number;
}): ConfiguracaoRecord {
  if (
    typeof record.valor !== "string" &&
    typeof record.valor !== "number" &&
    typeof record.valor !== "boolean"
  ) {
    throw new Error("Valor de configuração persistido inválido.");
  }
  return { ...record, valor: record.valor };
}

class PrismaConfiguracaoTransaction implements ConfiguracaoTransaction {
  constructor(private readonly transaction: Prisma.TransactionClient) {}

  async acquireLock(chave: string): Promise<void> {
    await this.transaction.$queryRaw`
      SELECT pg_advisory_xact_lock(
        hashtextextended(${`admin:configuracao:${chave}`}, 0)
      )::text AS acquired
    `;
  }

  async findByKey(chave: string): Promise<ConfiguracaoRecord | null> {
    const record = await this.transaction.configuracao.findUnique({
      where: { chave },
      select,
    });
    return record ? toRecord(record) : null;
  }

  async create(input: {
    chave: string;
    valor: ConfiguracaoValor;
  }): Promise<ConfiguracaoRecord> {
    return toRecord(
      await this.transaction.configuracao.create({
        data: { chave: input.chave, valor: input.valor },
        select,
      }),
    );
  }

  async update(input: {
    chave: string;
    valor: ConfiguracaoValor;
    versao: number;
  }): Promise<ConfiguracaoRecord | null> {
    const updated = await this.transaction.configuracao.updateMany({
      where: { chave: input.chave, versao: input.versao },
      data: { valor: input.valor, versao: { increment: 1 } },
    });
    return updated.count === 1 ? this.findByKey(input.chave) : null;
  }

  async createAudit(input: {
    configuracaoId: string;
    action: "CRIACAO" | "ATUALIZACAO";
    usuarioId: string;
    requestId: string;
    version: number;
    previous: { valor: ConfiguracaoValor };
    next: { valor: ConfiguracaoValor };
    criticidade: "NORMAL" | "ALTA";
  }): Promise<void> {
    await this.transaction.auditoria.create({
      data: {
        modulo: "ADMIN",
        entidade: "CONFIGURACAO",
        entidadeId: input.configuracaoId,
        acao: input.action,
        dadosAnteriores: input.previous,
        dadosNovos: input.next,
        camposAlterados: ["valor"],
        usuarioId: input.usuarioId,
        requestId: input.requestId,
        versaoEntidade: input.version,
        criticidade: input.criticidade,
      },
    });
  }
}

export class PrismaConfiguracaoRepository implements ConfiguracaoRepository {
  constructor(private readonly prisma: ConfiguracaoPrismaClient) {}

  async findManyByKeys(
    chaves: readonly string[],
  ): Promise<ConfiguracaoRecord[]> {
    if (chaves.length === 0) return [];
    const records = await this.prisma.configuracao.findMany({
      where: { chave: { in: [...chaves] } },
      select,
    });
    return records.map(toRecord);
  }

  withTransaction<T>(
    operation: (transaction: ConfiguracaoTransaction) => Promise<T>,
  ): Promise<T> {
    return this.prisma.$transaction(
      (transaction) =>
        operation(new PrismaConfiguracaoTransaction(transaction)),
      { maxWait: 5_000, timeout: 15_000 },
    );
  }
}
