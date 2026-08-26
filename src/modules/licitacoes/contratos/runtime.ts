import "server-only";

import { prisma } from "@/core/database/prisma";

import { PrismaContratoRepository } from "./contratos.repository";
import { ContratoService } from "./contratos.service";
import { PrismaVigenciaRepository } from "../vigencia/vigencia.repository";
import { VigenciaService } from "../vigencia/vigencia.service";

export function createContratoRuntime() {
  return {
    contratos: new ContratoService(
      new PrismaContratoRepository(prisma),
      new VigenciaService(new PrismaVigenciaRepository(prisma)),
    ),
  };
}
