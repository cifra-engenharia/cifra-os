import "server-only";
import { prisma } from "@/core/database/prisma";
import { requirePermission } from "@/modules/auth/authorization/authorization.server";
import { PrismaUsuarioEmailRepository } from "./usuario-email.repository";
import { SupabaseUsuarioEmailAuthGateway } from "./usuario-email.auth.gateway";
import { UsuarioEmailService } from "./usuario-email.service";
export function createUsuarioEmailRuntime() {
  return new UsuarioEmailService(
    new PrismaUsuarioEmailRepository(prisma),
    new SupabaseUsuarioEmailAuthGateway(),
    requirePermission,
  );
}
