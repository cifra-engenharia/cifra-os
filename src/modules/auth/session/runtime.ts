import "server-only";

import { z } from "zod";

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
  const sessionRepository = new PrismaSessionPolicyRepository(prisma);
  const sessionPolicy = new EnforceSessionPolicyService(
    sessionRepository,
    createConfiguracaoRuntime().seguranca,
  );

  return {
    authGateway,
    sessionPolicy,
    async revokeCurrentApplicationSession() {
      const claims = await authGateway.getClaims();
      const sessionId = z.uuid().safeParse(claims?.session_id);
      const authUserId = z.uuid().safeParse(claims?.sub);
      if (sessionId.success && authUserId.success) {
        await sessionRepository.revoke(sessionId.data, authUserId.data);
        const { createMapaUsuariosRuntime } = await import(
          "@/modules/mapa-usuarios/runtime"
        );
        await createMapaUsuariosRuntime()
          .marcarOfflineSeSemSessaoAtiva(authUserId.data)
          .catch(() => undefined);
      }
    },
    resolveAccess: new ResolveSessionAccessService(
      repository,
      authGateway,
      sessionPolicy,
      createAdminTransferRuntime(),
    ),
  };
}
