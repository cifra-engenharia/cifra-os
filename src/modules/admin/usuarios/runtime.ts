import "server-only";

import { prisma } from "@/core/database/prisma";

import { PrismaUsuarioRepository } from "./usuarios.repository";
import { UsuarioService } from "./usuarios.service";

export function createUsuarioRuntime() {
  return { usuarios: new UsuarioService(new PrismaUsuarioRepository(prisma)) };
}
