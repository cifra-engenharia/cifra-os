import "server-only";

import { prisma } from "@/core/database/prisma";
import { createSupabaseServerClient } from "@/core/supabase/server";
import { createConfiguracaoRuntime } from "@/modules/admin/configuracoes/runtime";

import { PrismaSessionAccessRepository } from "./session-access.repository";
import { ResolveSessionAccessService } from "./session-access.service";
import { SupabaseSessionAuthGateway } from "./session-auth.gateway";
import { PrismaSessionPolicyRepository } from "./session-policy.repository";
import { EnforceSessionPolicyService } from "./session-policy.service";
import { createAdminTransferRuntime } from "@/modules/admin/substituicao-admin/runtime";

export async function createSessionRuntime() {
  const supabase = await createSupabaseServerClient();
  const authGateway = new SupabaseSessionAuthGateway(supabase);
  const repository = new PrismaSessionAccessRepository(prisma);
  const sessionPolicy = new EnforceSessionPolicyService(
    new PrismaSessionPolicyRepository(prisma),
    createConfiguracaoRuntime().seguranca,
  );

  return {
    authGateway,
    sessionPolicy,
    resolveAccess: new ResolveSessionAccessService(
      repository,
      authGateway,
      sessionPolicy,
      createAdminTransferRuntime(),
    ),
  };
}
