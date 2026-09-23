import "server-only";

import { prisma } from "@/core/database/prisma";
import { createConfiguracaoRuntime } from "@/modules/admin/configuracoes/runtime";

import { PrismaTemporaryPasswordRepository } from "./temporary-password.repository";
import { TemporaryPasswordService } from "./temporary-password.service";

export function createTemporaryPasswordRuntime() {
  const repository = new PrismaTemporaryPasswordRepository(prisma);
  return {
    service: new TemporaryPasswordService(
      repository,
      createConfiguracaoRuntime().seguranca,
    ),
    repository,
  };
}
