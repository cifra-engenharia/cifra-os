import "server-only";
import { prisma } from "@/core/database/prisma";
import { requirePermission } from "@/modules/auth/authorization/authorization.server";
import { PrismaUsuarioStatusRepository } from "./usuario-status.repository";
import { UsuarioStatusService } from "./usuario-status.service";

export function createUsuarioStatusRuntime() {
  return new UsuarioStatusService(
    new PrismaUsuarioStatusRepository(prisma),
    requirePermission,
  );
}
