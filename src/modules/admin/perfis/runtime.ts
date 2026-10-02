import "server-only";
import { prisma } from "@/core/database/prisma";
import { requirePermission } from "@/modules/auth/authorization/authorization.server";
import { PrismaPerfilRepository } from "./perfis.repository";
import { PerfilService } from "./perfis.service";

export function createPerfilRuntime() {
  return new PerfilService(
    new PrismaPerfilRepository(prisma),
    requirePermission,
  );
}
