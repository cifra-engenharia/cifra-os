import "server-only";

import { prisma } from "@/core/database/prisma";

import { PrismaUsuarioRepository } from "./usuarios.repository";
import { UsuarioService } from "./usuarios.service";
import { PrismaCriarUsuarioRepository } from "./criar-usuario.repository";
import { SupabaseCriarUsuarioAuthGateway } from "./criar-usuario.auth.gateway";
import { CriarUsuarioService } from "./criar-usuario.service";
import { createTemporaryPasswordRuntime } from "@/modules/auth/senha-temporaria/runtime";

export function createUsuarioRuntime() {
  return {
    usuarios: new UsuarioService(new PrismaUsuarioRepository(prisma)),
    criarUsuario: new CriarUsuarioService(
      new PrismaCriarUsuarioRepository(prisma),
      new SupabaseCriarUsuarioAuthGateway(),
      createTemporaryPasswordRuntime().service,
    ),
  };
}
