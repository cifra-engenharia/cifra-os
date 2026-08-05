import "server-only";

import { prisma } from "@/core/database/prisma";
import { createSessionRuntime } from "@/modules/auth/session/runtime";

import { PrismaAuthorizationRepository } from "./authorization.repository";
import { AuthorizationService } from "./authorization.service";

export async function createAuthorizationRuntime() {
  const sessionRuntime = await createSessionRuntime();
  const repository = new PrismaAuthorizationRepository(prisma);

  return {
    authorization: new AuthorizationService(
      sessionRuntime.resolveAccess,
      repository,
    ),
  };
}
