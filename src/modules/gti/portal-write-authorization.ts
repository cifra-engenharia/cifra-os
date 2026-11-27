import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { acquirePerfisLock } from "@/modules/admin/perfis/perfis-lock";
import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";
import { PrismaAuthorizationRepository } from "@/modules/auth/authorization/authorization.repository";

export async function autorizarEscritaPortal(
  tx: Prisma.TransactionClient,
  executor: string,
  permissoes: readonly string[],
) {
  await acquirePerfisLock(tx);
  // A substituição do Admin usa outro bloqueio. A linha do executor cobre esse fluxo.
  await tx.$queryRaw`SELECT id FROM usuarios WHERE id = ${executor}::uuid FOR SHARE`;
  const usuario = await tx.usuario.findUnique({
    where: { id: executor },
    select: {
      status: true,
      tipoUsuario: true,
      bloqueioTecnicoEmail: true,
      trocaSenhaObrigatoria: true,
    },
  });
  if (
    usuario?.status !== "ATIVO" ||
    usuario.bloqueioTecnicoEmail ||
    usuario.trocaSenhaObrigatoria
  ) {
    throw new AuthorizationError("ACCESS_DENIED");
  }
  if (usuario.tipoUsuario === "ADMIN") return;

  const concedidas = await new PrismaAuthorizationRepository(
    tx,
  ).findEffectivePermissionCodes(executor);
  if (!permissoes.every((permissao) => concedidas.includes(permissao))) {
    throw new AuthorizationError("ACCESS_DENIED");
  }
}
