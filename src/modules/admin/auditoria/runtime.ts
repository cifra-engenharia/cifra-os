import "server-only";
import { prisma } from "@/core/database/prisma";
import { requirePermission } from "@/modules/auth/authorization/authorization.server";
import { PrismaAuditQueryRepository } from "./consulta.repository";
import { AuditQueryService } from "./consulta.service";
export function createAuditQueryRuntime() {
  return new AuditQueryService(
    new PrismaAuditQueryRepository(prisma),
    requirePermission,
  );
}
