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

export type UsuarioStatusRecord = {
  id: string;
  email: string;
  tipoUsuario: TipoUsuario;
  status: StatusUsuario;
  versao: number;
  temPerfilAtivo: boolean;
};
export interface UsuarioStatusTransaction {
  user(id: string): Promise<UsuarioStatusRecord | null>;
  update(id: string, versao: number, status: StatusUsuario): Promise<boolean>;
  revokeSessions(id: string): Promise<void>;
  audit(input: AdminAuditInput): Promise<void>;
}
export interface UsuarioStatusRepository {
  withTransaction<T>(
    operation: (tx: UsuarioStatusTransaction) => Promise<T>,
  ): Promise<T>;
}
export class PrismaUsuarioStatusRepository implements UsuarioStatusRepository {
  constructor(private readonly prisma: PrismaClient) {}
  withTransaction<T>(operation: (tx: UsuarioStatusTransaction) => Promise<T>) {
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
                  where: { perfil: { ativo: true } },
                  select: { perfilId: true },
                  take: 1,
                },
              },
            });
            if (!user) return null;
            const { perfis, ...fields } = user;
            return { ...fields, temPerfilAtivo: perfis.length > 0 };
          },
          update: async (id, versao, status) =>
            (
              await tx.usuario.updateMany({
                where: { id, versao, tipoUsuario: "REGULAR" },
                data: { status, versao: { increment: 1 } },
              })
            ).count === 1,
          revokeSessions: async (id) => {
            await tx.sessaoAplicacao.deleteMany({ where: { usuarioId: id } });
          },
          audit: (input) => writeAdminAudit(tx, input),
        });
      },
      { isolationLevel: "ReadCommitted", timeout: 15000 },
    );
  }
}
