import "server-only";
import { prisma } from "@/core/database/prisma";
import { requirePermission } from "@/modules/auth/authorization/authorization.server";
import { PrismaUsuarioPerfisRepository } from "./usuario-perfis.repository";
import { UsuarioPerfisService } from "./usuario-perfis.service";

export function createUsuarioPerfisRuntime() {
  return new UsuarioPerfisService(
    new PrismaUsuarioPerfisRepository(prisma),
    requirePermission,
  );
}
