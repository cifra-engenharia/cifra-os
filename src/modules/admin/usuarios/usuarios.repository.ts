import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { readRetencaoHistory } from "../auditoria/retencao.repository";
import type {
  RetencaoClassificacao,
  RetencaoHistory,
} from "../auditoria/retencao.service";

import type { UsuarioListInput } from "./usuarios.schemas";

const userListInclude = {
  funcionario: { select: { id: true, nome: true } },
  perfis: {
    include: { perfil: { select: { id: true, nome: true, ativo: true } } },
  },
} satisfies Prisma.UsuarioInclude;

const userDetailInclude = {
  funcionario: { select: { id: true, nome: true } },
  perfis: {
    include: {
      perfil: {
        select: {
          id: true,
          nome: true,
          ativo: true,
          permissoes: { select: { permissao: { select: { codigo: true } } } },
        },
      },
    },
  },
  redefinicoesRecebidas: {
    orderBy: { createdAt: "desc" },
    take: 1,
    select: {
      status: true,
      expiraEm: true,
      usadaEm: true,
      invalidadaEm: true,
      tentativasFalhas: true,
    },
  },
} satisfies Prisma.UsuarioInclude;

export type UsuarioListRecord = Prisma.UsuarioGetPayload<{
  include: typeof userListInclude;
}>;

export type UsuarioListResult = { items: UsuarioListRecord[]; total: number };
export type UsuarioDetailRecord = Prisma.UsuarioGetPayload<{
  include: typeof userDetailInclude;
}>;
export type UsuarioHistoryRecord = {
  id: string;
  modulo: string;
  acao: string;
  createdAt: Date;
  retencao?: RetencaoClassificacao;
  usuarioIncorporadoEmail?: string | null;
  usuario?: { email: string; funcionario: { nome: string } | null } | null;
};
export type UsuarioDetailResult = {
  usuario: UsuarioDetailRecord;
  historico: UsuarioHistoryRecord[];
  todasPermissoes: string[];
};

export type UsuarioReferenceData = {
  perfis: Array<{ id: string; nome: string }>;
  funcionarios: Array<{ id: string; nome: string; disponivel: boolean }>;
};

export interface UsuarioRepository {
  list(
    input: UsuarioListInput & { pageSize: number },
  ): Promise<UsuarioListResult>;
  references(): Promise<UsuarioReferenceData>;
  findDetail(id: string): Promise<UsuarioDetailSnapshot | null>;
}

export type UsuarioDetailSnapshot = UsuarioDetailResult & {
  retencaoHistory: RetencaoHistory;
};

type UsuarioPrismaClient = Pick<
  PrismaClient,
  "usuario" | "perfil" | "funcionario" | "$transaction"
>;

export class PrismaUsuarioRepository implements UsuarioRepository {
  constructor(private readonly prisma: UsuarioPrismaClient) {}

  async list(
    input: UsuarioListInput & { pageSize: number },
  ): Promise<UsuarioListResult> {
    const conditions: Prisma.UsuarioWhereInput[] = [];
    if (input.busca) {
      conditions.push({
        OR: [
          { nome: { contains: input.busca, mode: "insensitive" } },
          { email: { contains: input.busca, mode: "insensitive" } },
          {
            funcionario: {
              nome: { contains: input.busca, mode: "insensitive" },
            },
          },
        ],
      });
    }
    if (input.status !== "TODOS") conditions.push({ status: input.status });
    if (input.tipo !== "TODOS") conditions.push({ tipoUsuario: input.tipo });
    if (input.perfilId)
      conditions.push({ perfis: { some: { perfilId: input.perfilId } } });
    if (input.funcionarioId)
      conditions.push({ funcionarioId: input.funcionarioId });
    const where: Prisma.UsuarioWhereInput = conditions.length
      ? { AND: conditions }
      : {};
    const [items, total] = await Promise.all([
      this.prisma.usuario.findMany({
        where,
        include: userListInclude,
        orderBy: [{ email: "asc" }, { id: "asc" }],
        skip: (input.pagina - 1) * input.pageSize,
        take: input.pageSize,
      }),
      this.prisma.usuario.count({ where }),
    ]);
    return { items, total };
  }

  async references(): Promise<UsuarioReferenceData> {
    const [perfis, funcionarios] = await Promise.all([
      this.prisma.perfil.findMany({
        where: { ativo: true },
        select: { id: true, nome: true },
        orderBy: { nome: "asc" },
      }),
      this.prisma.funcionario.findMany({
        select: { id: true, nome: true, usuario: { select: { id: true } } },
        orderBy: [{ nome: "asc" }, { id: "asc" }],
      }),
    ]);
    return { perfis, funcionarios: funcionarios.map(({ id, nome, usuario }) => ({ id, nome, disponivel: !usuario })) };
  }

  async findDetail(id: string): Promise<UsuarioDetailSnapshot | null> {
    return this.prisma.$transaction(
      async (tx) => {
        const usuario = await tx.usuario.findUnique({
          where: { id },
          include: userDetailInclude,
        });
        if (!usuario) return null;
        const [historico, permissoes] = await Promise.all([
          tx.auditoria.findMany({
            where: { entidadeId: id },
            select: {
              id: true,
              modulo: true,
              acao: true,
              createdAt: true,
              usuarioIncorporadoEmail: true,
              usuario: { select: { email: true, funcionario: { select: { nome: true } } } },
            },
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            take: 20,
          }),
          tx.permissao.findMany({
            select: { codigo: true },
            orderBy: { codigo: "asc" },
          }),
        ]);
        return {
          usuario,
          historico,
          todasPermissoes: permissoes.map((item) => item.codigo),
          retencaoHistory: await readRetencaoHistory(tx),
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }
}
