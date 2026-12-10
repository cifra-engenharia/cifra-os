import "server-only";

import { prisma } from "@/core/database/prisma";

import { PrismaContratoRepository } from "./contratos.repository";
import { ContratoService } from "./contratos.service";

export function createContratoRuntime() {
  const repository = new PrismaContratoRepository(prisma);
  return {
    contratos: new ContratoService(repository),
    buscarResumos: (termo: string, limite: number) =>
      repository.buscarResumos(termo, limite),
  };
}
