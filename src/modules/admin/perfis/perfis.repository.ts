import "server-only";
import type {
  Perfil,
  Permissao,
  Prisma,
  PrismaClient,
  StatusUsuario,
} from "@/generated/prisma/client";
import {
  writeAdminAudit,
  type AdminAuditInput,
} from "@/core/audit/admin-audit";
import { acquirePerfisLock } from "./perfis-lock";

export type PerfilRecord = Perfil;
const usuarioSelect = {
  id: true,
  email: true,
  status: true,
  tipoUsuario: true,
  versao: true,
  perfis: { select: { perfilId: true, perfil: { select: { ativo: true } } } },
} as const satisfies Prisma.UsuarioSelect;
export type UsuarioImpacto = Prisma.UsuarioGetPayload<{
  select: typeof usuarioSelect;
}>;
const permissionUserSelect = {
  ...usuarioSelect,
  perfis: {
    select: {
      perfilId: true,
      perfil: {
        select: {
          ativo: true,
          permissoes: { select: { permissao: { select: { codigo: true } } } },
        },
      },
    },
  },
} as const satisfies Prisma.UsuarioSelect;
export type UsuarioImpactoPermissoes = Prisma.UsuarioGetPayload<{
  select: typeof permissionUserSelect;
}>;
export interface PerfilTransaction {
  catalog(): Promise<Permissao[]>;
  permissions(id: string): Promise<Permissao[]>;
  permissionUsers(id: string): Promise<UsuarioImpactoPermissoes[]>;
  changePermissions(
    id: string,
    added: string[],
    removed: string[],
  ): Promise<void>;
  find(id: string): Promise<PerfilRecord | null>;
  names(): Promise<PerfilRecord[]>;
  users(id: string): Promise<UsuarioImpacto[]>;
  create(data: {
    nome: string;
    descricao: string | null;
  }): Promise<PerfilRecord>;
  update(
    id: string,
    versao: number,
    data: { nome?: string; descricao?: string | null; ativo?: boolean },
  ): Promise<PerfilRecord | null>;
  updateUser(
    id: string,
    versao: number,
    status: StatusUsuario,
  ): Promise<boolean>;
  audit(input: AdminAuditInput): Promise<void>;
}
export interface PerfilRepository {
  list(input: {
    busca: string;
    status: string;
    pagina: number;
  }): Promise<{ items: PerfilRecord[]; total: number }>;
  withTransaction<T>(
    operation: (tx: PerfilTransaction) => Promise<T>,
  ): Promise<T>;
}
export class PrismaPerfilRepository implements PerfilRepository {
  constructor(private readonly prisma: PrismaClient) {}
  async list(input: { busca: string; status: string; pagina: number }) {
    const where: Prisma.PerfilWhereInput = {
      nome: { contains: input.busca, mode: "insensitive" },
      ...(input.status === "TODOS" ? {} : { ativo: input.status === "ATIVO" }),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.perfil.findMany({
        where,
        orderBy: [{ nome: "asc" }, { id: "asc" }],
        skip: (input.pagina - 1) * 20,
        take: 20,
      }),
      this.prisma.perfil.count({ where }),
    ]);
    return { items, total };
  }
  withTransaction<T>(operation: (tx: PerfilTransaction) => Promise<T>) {
    return this.prisma.$transaction(
      async (tx) => {
        await acquirePerfisLock(tx);
        return operation({
          catalog: () => tx.permissao.findMany({ orderBy: { codigo: "asc" } }),
          permissions: async (id) =>
            (
              await tx.perfilPermissao.findMany({
                where: { perfilId: id },
                include: { permissao: true },
                orderBy: { permissao: { codigo: "asc" } },
              })
            ).map((item) => item.permissao),
          permissionUsers: (id) =>
            tx.usuario.findMany({
              where: { perfis: { some: { perfilId: id } } },
              select: permissionUserSelect,
              orderBy: { id: "asc" },
            }),
          changePermissions: async (id, added, removed) => {
            if (removed.length)
              await tx.perfilPermissao.deleteMany({
                where: { perfilId: id, permissaoId: { in: removed } },
              });
            if (added.length)
              await tx.perfilPermissao.createMany({
                data: added.map((permissaoId) => ({
                  perfilId: id,
                  permissaoId,
                })),
              });
          },
          find: (id) => tx.perfil.findUnique({ where: { id } }),
          names: () => tx.perfil.findMany(),
          users: (id) =>
            tx.usuario.findMany({
              where: { perfis: { some: { perfilId: id } } },
              select: usuarioSelect,
              orderBy: { id: "asc" },
            }),
          create: (data) => tx.perfil.create({ data }),
          update: async (id, versao, data) => {
            const result = await tx.perfil.updateMany({
              where: { id, versao },
              data: { ...data, versao: { increment: 1 } },
            });
            return result.count
              ? tx.perfil.findUnique({ where: { id } })
              : null;
          },
          updateUser: async (id, versao, status) =>
            (
              await tx.usuario.updateMany({
                where: { id, versao },
                data: { status, versao: { increment: 1 } },
              })
            ).count === 1,
          audit: (input) => writeAdminAudit(tx, input),
        });
      },
      { isolationLevel: "ReadCommitted", timeout: 15000 },
    );
  }
}
