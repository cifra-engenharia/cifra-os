import "server-only";

import { prisma } from "@/core/database/prisma";

import { PrismaVigenciaRepository } from "./vigencia.repository";
import { VigenciaService } from "./vigencia.service";

export function createVigenciaRuntime() {
  return {
    vigencia: new VigenciaService(new PrismaVigenciaRepository(prisma)),
  };
}
