import "server-only";

import type { PrismaClient } from "@/generated/prisma/client";
import { writeAdminAudit } from "@/core/audit/admin-audit";
import type {
  UsuarioTelefoneRepository,
  UsuarioTelefoneTransaction,
} from "./usuario-telefone.service";

export class PrismaUsuarioTelefoneRepository
  implements UsuarioTelefoneRepository
{
  constructor(private readonly prisma: PrismaClient) {}

  withTransaction<T>(
    operation: (tx: UsuarioTelefoneTransaction) => Promise<T>,
  ): Promise<T> {
    return this.prisma.$transaction(
      (tx) =>
        operation({
          user: (id) =>
            tx.usuario.findUnique({
              where: { id },
              select: {
                id: true,
                tipoUsuario: true,
                telefoneFuncional: true,
                versao: true,
              },
            }),
          update: async (id, versao, telefoneFuncional) =>
            (
              await tx.usuario.updateMany({
                where: { id, versao, tipoUsuario: "REGULAR" },
                data: { telefoneFuncional, versao: { increment: 1 } },
              })
            ).count === 1,
          audit: (input) => writeAdminAudit(tx, input),
        }),
      { isolationLevel: "ReadCommitted", timeout: 15_000 },
    );
  }
}
