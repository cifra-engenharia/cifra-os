import "server-only";

import { prisma } from "@/core/database/prisma";

import { PrismaFuncionarioRepository } from "./funcionarios.repository";
import { FuncionarioService } from "./funcionarios.service";

export function createFuncionarioRuntime() {
  return {
    funcionarios: new FuncionarioService(
      new PrismaFuncionarioRepository(prisma),
    ),
  };
}
