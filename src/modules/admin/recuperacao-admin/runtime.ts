import "server-only";
import { prisma } from "@/core/database/prisma";
import { requirePermission } from "@/modules/auth/authorization/authorization.server";
import { createTemporaryPasswordRuntime } from "@/modules/auth/senha-temporaria/runtime";
import { createEventoNotificacaoRuntime } from "../notificacoes/eventos.runtime";
import { PrismaAdminRecoveryRepository } from "./recuperacao-admin.repository";
import { AdminRecoveryService } from "./recuperacao-admin.service";

export function createAdminRecoveryRuntime() {
  return new AdminRecoveryService(
    new PrismaAdminRecoveryRepository(prisma),
    createTemporaryPasswordRuntime().service,
    createEventoNotificacaoRuntime(),
    requirePermission,
  );
}
