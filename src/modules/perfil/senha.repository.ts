import "server-only";
import type { PrismaClient, Prisma } from "@/generated/prisma/client";
import { writeAdminAudit } from "@/core/audit/admin-audit";
type Tentativa = { id: string; usuarioId: string };
const abertas = ["ENVIANDO", "INCERTA"];
async function audit(
  tx: Prisma.TransactionClient,
  op: Tentativa,
  estado: string,
) {
  await writeAdminAudit(tx, {
    entity: "USUARIO",
    entityId: op.usuarioId,
    actorId: op.usuarioId,
    requestId: op.id,
    action:
      estado === "CONCLUIDA" ? "ALTERACAO_SENHA" : "TENTATIVA_TROCA_PERFIL",
    severity: "ALTA",
    after: {
      estadoTroca: estado,
      ...(estado === "CONCLUIDA" && { senhaAlterada: true }),
    },
    changedFields: ["estadoTroca"],
  });
}
export async function superarTroca(
  tx: Prisma.TransactionClient,
  usuarioId: string,
) {
  const pendente = await tx.trocaSenhaPerfil.findFirst({
    where: { usuarioId, estado: { in: abertas } },
  });
  if (pendente) {
    const r = await tx.trocaSenhaPerfil.updateMany({
      where: { id: pendente.id, estado: { in: abertas } },
      data: { estado: "SUPERADA" },
    });
    if (r.count) await audit(tx, pendente, "SUPERADA");
  }
}
export class SenhaRepository {
  constructor(private db: PrismaClient) {}
  usuario(id: string) {
    return this.db.usuario.findFirst({
      where: {
        id,
        tipoUsuario: "REGULAR",
        status: "ATIVO",
        trocaSenhaObrigatoria: false,
      },
      select: { authUserId: true, email: true },
    });
  }
  async consultar(usuarioId: string, id?: string) {
    const op = await this.db.trocaSenhaPerfil.findFirst({
      where: { usuarioId, id },
      orderBy: { createdAt: "desc" },
    });
    if (
      op?.estado === "ENVIANDO" &&
      Date.now() - op.createdAt.getTime() > 120000
    )
      return this.finalizar(op, "INCERTA");
    return op?.estado ?? null;
  }
  async reservar(op: Tentativa) {
    return this.db.$transaction(async (tx) => {
      const { count } = await tx.trocaSenhaPerfil.createMany({
        data: [{ id: op.id, usuarioId: op.usuarioId, estado: "ENVIANDO" }],
        skipDuplicates: true,
      });
      if (count) await audit(tx, op, "ENVIANDO");
      return count === 1;
    });
  }
  async finalizar(op: Tentativa, estado: string) {
    return this.db.$transaction(async (tx) => {
      const where = { id: op.id, usuarioId: op.usuarioId };
      const { count } = await tx.trocaSenhaPerfil.updateMany({
        where: { ...where, estado: "ENVIANDO" },
        data: { estado },
      });
      if (count) await audit(tx, op, estado);
      return (await tx.trocaSenhaPerfil.findFirstOrThrow({ where })).estado;
    });
  }
  pendentes() {
    return this.db.trocaSenhaPerfil.findMany({
      where: { estado: { in: abertas } },
      select: { id: true, usuarioId: true, estado: true, createdAt: true },
      orderBy: { createdAt: "asc" },
    });
  }
}
