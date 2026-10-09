import "server-only";

import { prisma } from "@/core/database/prisma";

import { PrismaContratoRepository } from "./contratos.repository";
import { ContratoService } from "./contratos.service";

export function createContratoRuntime() {
  return {
    contratos: new ContratoService(new PrismaContratoRepository(prisma)),
  };
}
