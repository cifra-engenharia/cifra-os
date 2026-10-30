import "server-only";
import { prisma } from "@/core/database/prisma";
import { requireAdmin } from "@/modules/auth/authorization/authorization.server";
import { createConfiguracaoRuntime } from "../configuracoes/runtime";
import { PrismaAdminTransferRepository } from "./substituicao-admin.repository";
import { SupabaseAdminTransferAuthGateway } from "./substituicao-admin.auth.gateway";
import { AdminTransferService } from "./substituicao-admin.service";

export function createAdminTransferRuntime() {
  return new AdminTransferService(
    new PrismaAdminTransferRepository(prisma),
    new SupabaseAdminTransferAuthGateway(),
    createConfiguracaoRuntime().seguranca,
    requireAdmin,
  );
}
