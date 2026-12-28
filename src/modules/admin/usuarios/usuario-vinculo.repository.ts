import "server-only";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { writeAdminAudit } from "@/core/audit/admin-audit";
import { VinculoError, type VinculoInput } from "./usuario-vinculo.service";

function operations(tx: Prisma.TransactionClient) {
  return {
    async user(id: string) {
      const [lock] = await tx.$queryRaw<
        Array<{ locked: boolean }>
      >`SELECT pg_try_advisory_xact_lock(hashtextextended(${"admin.email:" + id},0)) AS locked`;
      if (!lock.locked) throw new VinculoError("CONFLITO");
      return tx.usuario.findUnique({
        where: { id },
        select: {
          authUserId: true,
          email: true,
          funcionarioId: true,
          tipoUsuario: true,
          versao: true,
          bloqueioTecnicoEmail: true,
        },
      });
    },
    employee: (id: string) =>
      tx.funcionario.findUnique({
        where: { id },
        select: { usuario: { select: { id: true } } },
      }),
    async update(input: VinculoInput, previous: string | null) {
      const { id, versao, funcionarioId, actorId, requestId } = input;
      const result = await tx.usuario.updateMany({
        where: {
          id,
          versao,
          tipoUsuario: "REGULAR",
          bloqueioTecnicoEmail: false,
        },
        data: { funcionarioId, versao: { increment: 1 } },
      });
      if (result.count !== 1) throw new VinculoError("CONFLITO");
      await writeAdminAudit(tx, {
        entity: "USUARIO",
        entityId: id,
        action: "ATUALIZACAO",
        actorId,
        requestId,
        version: versao + 1,
        before: { funcionarioId: previous },
        after: { funcionarioId },
        changedFields: ["funcionarioId"],
      });
    },
  };
}
export class PrismaVinculoRepository {
  constructor(private prisma: PrismaClient) {}
  async transaction<T>(run: (tx: ReturnType<typeof operations>) => Promise<T>) {
    try {
      return await this.prisma.$transaction((tx) => run(operations(tx)), {
        timeout: 15000,
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      )
        throw new VinculoError("OCUPADO");
      throw error;
    }
  }
}
