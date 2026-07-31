import "server-only";

import { prisma } from "@/core/database/prisma";
import { createSupabaseServerClient } from "@/core/supabase/server";

import { PrismaSessionAccessRepository } from "./session-access.repository";
import { ResolveSessionAccessService } from "./session-access.service";
import { SupabaseSessionAuthGateway } from "./session-auth.gateway";

export async function createSessionRuntime() {
  const supabase = await createSupabaseServerClient();
  const authGateway = new SupabaseSessionAuthGateway(supabase);
  const repository = new PrismaSessionAccessRepository(prisma);

  return {
    authGateway,
    resolveAccess: new ResolveSessionAccessService(repository, authGateway),
  };
}
