import "server-only";

import { prisma } from "@/core/database/prisma";
import { resolveIncorporatedAccess } from "@/modules/auth/incorporacao/runtime";

import { PrismaAuthorizationRepository } from "./authorization.repository";
import { AuthorizationService } from "./authorization.service";

export async function createAuthorizationRuntime() {
  const repository = new PrismaAuthorizationRepository(prisma);

  return {
    authorization: new AuthorizationService(
      { execute: resolveIncorporatedAccess },
      repository,
    ),
  };
}
