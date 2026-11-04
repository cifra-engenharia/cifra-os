import "server-only";
import { prisma } from "@/core/database/prisma";
import { requireAdmin } from "@/modules/auth/authorization/authorization.server";
import { SupabaseUsuarioEmailAuthGateway } from "../usuarios/usuario-email.auth.gateway";
import { SupabaseAdminTransferAuthGateway } from "../substituicao-admin/substituicao-admin.auth.gateway";
import { PrismaReconciliacaoRepository } from "./reconciliacao.repository";
import { ReconciliacaoService } from "./reconciliacao.service";
export function createReconciliacaoRuntime() {
  return new ReconciliacaoService(
    new PrismaReconciliacaoRepository(prisma),
    new SupabaseUsuarioEmailAuthGateway(),
    new SupabaseAdminTransferAuthGateway(),
    requireAdmin,
  );
}
