import { requireAdmin } from "@/modules/auth/authorization/authorization.server";
import {
  privateApiError,
  privateApiJson,
} from "@/core/http/private-api-response";
import { prisma } from "@/core/database/prisma";
import { SenhaRepository } from "@/modules/perfil/senha.repository";
export async function GET() {
  try {
    await requireAdmin();
    const repo = new SenhaRepository(prisma);
    const pendentes = await repo.pendentes();
    for (const op of pendentes)
      if (
        op.estado === "ENVIANDO" &&
        Date.now() - op.createdAt.getTime() > 120000
      )
        await repo.consultar(op.usuarioId, op.id);
    return privateApiJson(await repo.pendentes());
  } catch (e) {
    return privateApiError(e);
  }
}
