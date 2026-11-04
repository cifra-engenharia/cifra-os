import "server-only";
import { prisma } from "@/core/database/prisma";
import { requirePermission } from "@/modules/auth/authorization/authorization.server";
import { createTemporaryPasswordRuntime } from "@/modules/auth/senha-temporaria/runtime";
import { PrismaUsuarioSenhaRepository } from "./usuario-senha.repository";
import { UsuarioSenhaService } from "./usuario-senha.service";

export function createUsuarioSenhaRuntime() {
  return new UsuarioSenhaService(
    new PrismaUsuarioSenhaRepository(prisma),
    createTemporaryPasswordRuntime().service,
    requirePermission,
  );
}
