import "server-only";

import { prisma } from "@/core/database/prisma";

import { PrismaAuditoriaRepository } from "./auditoria.repository";
import { AuditoriaService } from "./auditoria.service";

export function createAuditoriaRuntime() {
  return {
    auditoria: new AuditoriaService(new PrismaAuditoriaRepository(prisma)),
  };
}
