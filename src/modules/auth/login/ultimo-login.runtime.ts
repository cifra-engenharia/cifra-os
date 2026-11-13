import "server-only";
import { prisma } from "@/core/database/prisma";
import { createAdminLogger } from "@/modules/admin/logging";
import { RegistrarUltimoLoginService } from "./services/ultimo-login.service";
import { PrismaUltimoLoginRepository } from "./ultimo-login.repository";

export async function registrarUltimoLogin(
  usuarioId: string,
  requestId: string,
) {
  await new RegistrarUltimoLoginService(
    new PrismaUltimoLoginRepository(prisma),
    () =>
      createAdminLogger("usuarios.ultimo-login", requestId).log(
        "WARN",
        "failed",
      ),
  ).execute(usuarioId);
}
