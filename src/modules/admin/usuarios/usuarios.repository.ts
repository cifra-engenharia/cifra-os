import { Prisma, type PrismaClient } from "@/generated/prisma/client";

import type { UsuarioListInput } from "./usuarios.schemas";

const userListInclude = {
  funcionario: { select: { id: true, nome: true } },
  perfis: {
    include: { perfil: { select: { id: true, nome: true, ativo: true } } },
  },
} satisfies Prisma.UsuarioInclude;

export type UsuarioListRecord = Prisma.UsuarioGetPayload<{
  include: typeof userListInclude;
}>;

export type UsuarioListResult = { items: UsuarioListRecord[]; total: number };

export type UsuarioReferenceData = {
  perfis: Array<{ id: string; nome: string }>;
  funcionarios: Array<{ id: string; nome: string }>;
};

export interface UsuarioRepository {
  list(input: UsuarioListInput & { pageSize: number }): Promise<UsuarioListResult>;
  references(): Promise<UsuarioReferenceData>;
}

type UsuarioPrismaClient = Pick<PrismaClient, "usuario" | "perfil" | "funcionario">;

export class PrismaUsuarioRepository implements UsuarioRepository {
  constructor(private readonly prisma: UsuarioPrismaClient) {}

  async list(input: UsuarioListInput & { pageSize: number }): Promise<UsuarioListResult> {
    const conditions: Prisma.UsuarioWhereInput[] = [];
    if (input.busca) {
      conditions.push({
        OR: [
          { email: { contains: input.busca, mode: "insensitive" } },
          { funcionario: { nome: { contains: input.busca, mode: "insensitive" } } },
        ],
      });
    }
    if (input.status !== "TODOS") conditions.push({ status: input.status });
    if (input.tipo !== "TODOS") conditions.push({ tipoUsuario: input.tipo });
    if (input.perfilId) conditions.push({ perfis: { some: { perfilId: input.perfilId } } });
    if (input.funcionarioId) conditions.push({ funcionarioId: input.funcionarioId });
    const where: Prisma.UsuarioWhereInput = conditions.length ? { AND: conditions } : {};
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
      this.prisma.perfil.findMany({ where: { ativo: true }, select: { id: true, nome: true }, orderBy: { nome: "asc" } }),
      this.prisma.funcionario.findMany({ select: { id: true, nome: true }, orderBy: [{ nome: "asc" }, { id: "asc" }] }),
    ]);
    return { perfis, funcionarios };
  }
}
