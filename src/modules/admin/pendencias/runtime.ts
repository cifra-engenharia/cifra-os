import "server-only";

import { prisma } from "@/core/database/prisma";
import { requirePermission } from "@/modules/auth/authorization/authorization.server";
import { PrismaPendenciaRepository } from "./pendencias.repository";
import { PendenciaService } from "./pendencias.service";

export function createPendenciaRuntime() {
  return new PendenciaService(
    new PrismaPendenciaRepository(prisma),
    requirePermission,
  );
}
