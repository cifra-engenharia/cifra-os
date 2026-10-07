import "server-only";
import { prisma } from "@/core/database/prisma";
import { requireAuthenticatedUser } from "@/modules/auth/authorization/authorization.server";
import { PrismaNotificacaoRepository } from "./notificacoes.repository";
import { NotificacaoService } from "./notificacoes.service";
export function createNotificacaoRuntime() {
  return new NotificacaoService(
    new PrismaNotificacaoRepository(prisma),
    requireAuthenticatedUser,
  );
}
