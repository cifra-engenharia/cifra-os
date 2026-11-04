import "server-only";
import type {
  PrismaClient,
  StatusUsuario,
  TipoUsuario,
} from "@/generated/prisma/client";
import {
  PrismaTemporaryPasswordTransaction,
  type TemporaryPasswordTransaction,
} from "@/modules/auth/senha-temporaria/temporary-password.repository";
import { USUARIO_SENHA_PERMISSION } from "./usuario-senha.service";

export type UsuarioSenhaTarget = {
  id: string;
  tipoUsuario: TipoUsuario;
  status: StatusUsuario;
  bloqueioTecnicoEmail: boolean;
};
export interface UsuarioSenhaTransaction {
  credentials: TemporaryPasswordTransaction;
  target(id: string): Promise<UsuarioSenhaTarget | null>;
  authorizedActor(id: string): Promise<boolean>;
}
export interface UsuarioSenhaRepository {
  transaction<T>(work: (tx: UsuarioSenhaTransaction) => Promise<T>): Promise<T>;
}
export class PrismaUsuarioSenhaRepository implements UsuarioSenhaRepository {
  constructor(private readonly prisma: PrismaClient) {}
  transaction<T>(
    work: (tx: UsuarioSenhaTransaction) => Promise<T>,
  ): Promise<T> {
    return this.prisma.$transaction(
      async (tx) => {
        const credentials = new PrismaTemporaryPasswordTransaction(tx);
        // The deferred user guard and mandatory change use the same order.
        await credentials.lock("admin.transfer");
        return work({
          credentials,
          async target(id) {
            await credentials.lock(`user:${id}`);
            await tx.$queryRaw`SELECT id FROM usuarios WHERE id = ${id}::uuid FOR UPDATE`;
            return tx.usuario.findUnique({
              where: { id },
              select: {
                id: true,
                tipoUsuario: true,
                status: true,
                bloqueioTecnicoEmail: true,
              },
            });
          },
          async authorizedActor(id) {
            return Boolean(
              await tx.usuario.findFirst({
                where: {
                  id,
                  status: "ATIVO",
                  trocaSenhaObrigatoria: false,
                  bloqueioTecnicoEmail: false,
                  OR: [
                    { tipoUsuario: "ADMIN" },
                    {
                      tipoUsuario: "REGULAR",
                      perfis: {
                        some: {
                          perfil: {
                            ativo: true,
                            permissoes: {
                              some: {
                                permissao: { codigo: USUARIO_SENHA_PERMISSION },
                              },
                            },
                          },
                        },
                      },
                    },
                  ],
                },
                select: { id: true },
              }),
            );
          },
        });
      },
      { isolationLevel: "ReadCommitted", maxWait: 5000, timeout: 15000 },
    );
  }
}
