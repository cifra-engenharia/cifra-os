import { Prisma, type PrismaClient } from "@/generated/prisma/client";

import type { AuditoriaListInput } from "./auditoria.schemas";

export type AuditoriaRecord = {
  id: string;
  modulo: string;
  entidade: string;
  entidadeId: string;
  acao: string;
  dadosAnteriores: Prisma.JsonValue | null;
  dadosNovos: Prisma.JsonValue | null;
  camposAlterados: Prisma.JsonValue | null;
  usuarioId: string | null;
  usuarioIncorporadoEmail?: string | null;
  requestId: string | null;
  versaoEntidade: number | null;
  createdAt: Date;
  usuario: {
    id: string;
    email: string;
    funcionario: { nome: string } | null;
  } | null;
};

export type AuditoriaReferences = {
  usuarios: Array<{ id: string; nome: string; email: string }>;
  entidades: string[];
  acoes: string[];
  contratos: Array<{
    id: string;
    codigo: string | null;
    nomeFantasia: string | null;
  }>;
};

export type AuditoriaListResult = {
  items: AuditoriaRecord[];
  total: number;
  references: AuditoriaReferences;
};

export interface AuditoriaRepository {
  list(
    input: AuditoriaListInput & { pageSize: number },
  ): Promise<AuditoriaListResult>;
}

type AuditoriaPrismaClient = Pick<PrismaClient, "auditoria" | "contrato">;

const eventSelect = {
  id: true,
  modulo: true,
  entidade: true,
  entidadeId: true,
  acao: true,
  dadosAnteriores: true,
  dadosNovos: true,
  camposAlterados: true,
  usuarioId: true,
  usuarioIncorporadoEmail: true,
  requestId: true,
  versaoEntidade: true,
  createdAt: true,
  usuario: {
    select: {
      id: true,
      email: true,
      funcionario: { select: { nome: true } },
    },
  },
} satisfies Prisma.AuditoriaSelect;

export class PrismaAuditoriaRepository implements AuditoriaRepository {
  constructor(private readonly prisma: AuditoriaPrismaClient) {}

  async list(
    input: AuditoriaListInput & { pageSize: number },
  ): Promise<AuditoriaListResult> {
    const where: Prisma.AuditoriaWhereInput = {
      modulo: "LICITACOES",
      ...(input.usuarioId ? { usuarioId: input.usuarioId } : {}),
      ...(input.entidade ? { entidade: input.entidade } : {}),
      ...(input.acao ? { acao: input.acao } : {}),
      ...(input.contratoId
        ? { entidade: "CONTRATO", entidadeId: input.contratoId }
        : {}),
      ...(input.inicio || input.fim
        ? {
            createdAt: {
              ...(input.inicio ? { gte: new Date(input.inicio) } : {}),
              ...(input.fim ? { lte: new Date(input.fim) } : {}),
            },
          }
        : {}),
    };
    const baseWhere = { modulo: "LICITACOES" } as const;
    const skip = (input.pagina - 1) * input.pageSize;
    const [items, total, usuarios, entidades, acoes, contratoEvents] =
      await Promise.all([
        this.prisma.auditoria.findMany({
          where,
          select: eventSelect,
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          skip,
          take: input.pageSize,
        }),
        this.prisma.auditoria.count({ where }),
        this.prisma.auditoria.findMany({
          where: { ...baseWhere, usuarioId: { not: null } },
          select: {
            usuarioId: true,
            usuario: {
              select: {
                id: true,
                email: true,
                funcionario: { select: { nome: true } },
              },
            },
          },
          distinct: ["usuarioId"],
          orderBy: { usuarioId: "asc" },
        }),
        this.prisma.auditoria.findMany({
          where: baseWhere,
          select: { entidade: true },
          distinct: ["entidade"],
          orderBy: { entidade: "asc" },
        }),
        this.prisma.auditoria.findMany({
          where: baseWhere,
          select: { acao: true },
          distinct: ["acao"],
          orderBy: { acao: "asc" },
        }),
        this.prisma.auditoria.findMany({
          where: { ...baseWhere, entidade: "CONTRATO" },
          select: { entidadeId: true },
          distinct: ["entidadeId"],
        }),
      ]);

    const contratos =
      contratoEvents.length === 0
        ? []
        : await this.prisma.contrato.findMany({
            where: {
              id: { in: contratoEvents.map(({ entidadeId }) => entidadeId) },
            },
            select: { id: true, codigo: true, nomeFantasia: true },
            orderBy: [{ nomeFantasia: "asc" }, { codigo: "asc" }],
          });

    return {
      items,
      total,
      references: {
        usuarios: usuarios.flatMap(({ usuario }) =>
          usuario
            ? [
                {
                  id: usuario.id,
                  nome: usuario.funcionario?.nome ?? usuario.email,
                  email: usuario.email,
                },
              ]
            : [],
        ),
        entidades: entidades.map(({ entidade }) => entidade),
        acoes: acoes.map(({ acao }) => acao),
        contratos,
      },
    };
  }
}
