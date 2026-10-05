import "server-only";
import type {
  PrismaClient,
  StatusUsuario,
  TipoUsuario,
} from "@/generated/prisma/client";
import {
  writeAdminAudit,
  type AdminAuditInput,
} from "@/core/audit/admin-audit";
import { acquirePerfisLock } from "../perfis/perfis-lock";

export type UsuarioPerfisRecord = {
  id: string;
  email: string;
  tipoUsuario: TipoUsuario;
  status: StatusUsuario;
  versao: number;
  perfilIds: string[];
};
export type UsuarioPerfilOption = {
  id: string;
  nome: string;
  ativo: boolean;
  versao: number;
  permissoes: string[];
};
export interface UsuarioPerfisTransaction {
  user(id: string): Promise<UsuarioPerfisRecord | null>;
  profiles(): Promise<UsuarioPerfilOption[]>;
  update(id: string, versao: number, status: StatusUsuario): Promise<boolean>;
  change(id: string, added: string[], removed: string[]): Promise<void>;
  audit(input: AdminAuditInput): Promise<void>;
}
export interface UsuarioPerfisRepository {
  withTransaction<T>(
    operation: (tx: UsuarioPerfisTransaction) => Promise<T>,
  ): Promise<T>;
}
export class PrismaUsuarioPerfisRepository implements UsuarioPerfisRepository {
  constructor(private readonly prisma: PrismaClient) {}
  withTransaction<T>(operation: (tx: UsuarioPerfisTransaction) => Promise<T>) {
    return this.prisma.$transaction(
      async (tx) => {
        await acquirePerfisLock(tx);
        return operation({
          user: async (id) => {
            const user = await tx.usuario.findUnique({
              where: { id },
              select: {
                id: true,
                email: true,
                tipoUsuario: true,
                status: true,
                versao: true,
                perfis: {
                  select: { perfilId: true },
                  orderBy: { perfilId: "asc" },
                },
              },
            });
            if (!user) return null;
            const { perfis, ...fields } = user;
            return { ...fields, perfilIds: perfis.map((p) => p.perfilId) };
          },
          profiles: async () =>
            (
              await tx.perfil.findMany({
                select: {
                  id: true,
                  nome: true,
                  ativo: true,
                  versao: true,
                  permissoes: {
                    select: { permissao: { select: { codigo: true } } },
                  },
                },
                orderBy: [{ nome: "asc" }, { id: "asc" }],
              })
            ).map((p) => ({
              ...p,
              permissoes: p.permissoes.map((v) => v.permissao.codigo).sort(),
            })),
          update: async (id, versao, status) =>
            (
              await tx.usuario.updateMany({
                where: { id, versao },
                data: { status, versao: { increment: 1 } },
              })
            ).count === 1,
          change: async (id, added, removed) => {
            if (removed.length)
              await tx.usuarioPerfil.deleteMany({
                where: { usuarioId: id, perfilId: { in: removed } },
              });
            if (added.length)
              await tx.usuarioPerfil.createMany({
                data: added.map((perfilId) => ({ usuarioId: id, perfilId })),
              });
          },
          audit: (input) => writeAdminAudit(tx, input),
        });
      },
      { isolationLevel: "ReadCommitted", timeout: 15000 },
    );
  }
}
