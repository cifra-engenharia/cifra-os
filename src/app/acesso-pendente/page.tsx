import { randomUUID } from "node:crypto";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { isBasicPortalsSignupEnabled } from "@/core/config/env-server";
import { StatusUsuario } from "@/generated/prisma/client";
import {
  type CodigoInconsistenciaVinculoAuth,
  InconsistenciaVinculoAuthError,
} from "@/modules/auth/cadastro-publico/domain/errors";
import {
  confirmationReceiptCookie,
  readConfirmationReceipt,
} from "@/modules/auth/cadastro-publico/security/browser-proof";
import type {
  BootstrapUsuarioLocalInput,
  BootstrapUsuarioLocalOutput,
} from "@/modules/auth/cadastro-publico/domain/types";
import { extractAuthenticatedCadastroIdentity } from "@/modules/auth/cadastro-publico/services/auth-identity";
import type { SessionClaims } from "@/modules/auth/session/session-auth.gateway";
import type { InitialApplicationSession } from "@/modules/auth/session/session-policy.repository";

// Includes the post-response task that starts registration e-mails.
export const maxDuration = 60;

type AccessPendingSupabaseClient = {
  auth: {
    getClaims(): Promise<{
      data: { claims: SessionClaims } | null;
      error: unknown;
    }>;
    signOut(options: { scope: "local" }): Promise<{ error: unknown }>;
  };
};

type AccessPendingDependencies = {
  createSupabaseClient(): Promise<AccessPendingSupabaseClient>;
  bootstrap(
    input: BootstrapUsuarioLocalInput,
  ): Promise<BootstrapUsuarioLocalOutput>;
  prepararSessaoConfirmada?(
    claims: SessionClaims,
  ): Promise<InitialApplicationSession>;
  registrarInconsistencia(input: {
    requestId: string;
    codigo: CodigoInconsistenciaVinculoAuth;
  }): Promise<void>;
  requestIdFactory(): string;
  recuperarConfirmacao?(
    authUserId: string,
    sessionId: unknown,
  ): Promise<string | undefined>;
};

export type AccessPendingResolution =
  "LOGIN" | "PENDENTE" | "ATIVO" | "CONFIRMACAO_INVALIDA";

async function invalidateCurrentSession(
  supabase: AccessPendingSupabaseClient,
): Promise<void> {
  try {
    await supabase.auth.signOut({ scope: "local" });
  } catch {
    // O redirecionamento fechado é mantido mesmo se o logout falhar.
  }
}

async function auditInconsistency(
  dependencies: AccessPendingDependencies,
  requestId: string,
  codigo: CodigoInconsistenciaVinculoAuth,
): Promise<void> {
  try {
    await dependencies.registrarInconsistencia({ requestId, codigo });
  } catch {
    // A página não revela falhas internas de auditoria.
  }
}

export async function resolveAccessPending(
  dependencies: AccessPendingDependencies,
): Promise<AccessPendingResolution> {
  const supabase = await dependencies.createSupabaseClient();
  let claimsResult;

  try {
    claimsResult = await supabase.auth.getClaims();
  } catch {
    return "LOGIN";
  }

  if (claimsResult.error || !claimsResult.data?.claims) {
    return "LOGIN";
  }

  const requestId = dependencies.requestIdFactory();

  try {
    const identity = extractAuthenticatedCadastroIdentity(
      claimsResult.data.claims,
    );
    const cadastroPendenteId = await dependencies.recuperarConfirmacao?.(
      identity.authUserId,
      claimsResult.data.claims.session_id,
    );
    const sessaoConfirmada = cadastroPendenteId
      ? await dependencies.prepararSessaoConfirmada?.(claimsResult.data.claims)
      : undefined;
    const result = await dependencies.bootstrap({
      ...identity,
      requestId,
      ...(cadastroPendenteId ? { cadastroPendenteId } : {}),
      ...(sessaoConfirmada ? { sessaoConfirmada } : {}),
    });

    if (result.status === StatusUsuario.ATIVO) {
      return result.criado && !sessaoConfirmada ? "LOGIN" : "ATIVO";
    }

    if (result.status === StatusUsuario.INATIVO) {
      await auditInconsistency(
        dependencies,
        requestId,
        "USUARIO_LOCAL_INATIVO",
      );
      await invalidateCurrentSession(supabase);
      return "CONFIRMACAO_INVALIDA";
    }

    return "PENDENTE";
  } catch (error) {
    if (error instanceof InconsistenciaVinculoAuthError) {
      await auditInconsistency(dependencies, requestId, error.code);
      await invalidateCurrentSession(supabase);
      return "CONFIRMACAO_INVALIDA";
    }

    return "PENDENTE";
  }
}

async function createDefaultDependencies(): Promise<AccessPendingDependencies> {
  const [{ createSupabaseServerClient }, { createCadastroPublicoRuntime }] =
    await Promise.all([
      import("@/core/supabase/server"),
      import("@/modules/auth/cadastro-publico/services/runtime"),
    ]);
  const runtime = createCadastroPublicoRuntime();

  return {
    createSupabaseClient:
      createSupabaseServerClient as () => Promise<AccessPendingSupabaseClient>,
    bootstrap: (input) => runtime.bootstrapUsuarioLocal.execute(input),
    ...(isBasicPortalsSignupEnabled() && {
      async prepararSessaoConfirmada(claims: SessionClaims) {
        const { createSessionRuntime } =
          await import("@/modules/auth/session/runtime");
        const { sessionPolicy } = await createSessionRuntime();
        return sessionPolicy.prepareInitialSession(claims);
      },
    }),
    async recuperarConfirmacao(authUserId, sessionId) {
      return readConfirmationReceipt(
        (await cookies()).get(confirmationReceiptCookie)?.value,
        authUserId,
        sessionId,
      );
    },
    registrarInconsistencia: (input) =>
      runtime.registrarInconsistenciaAuth.execute(input),
    requestIdFactory: randomUUID,
  };
}

export default async function AccessPendingPage() {
  const resolution = await resolveAccessPending(
    await createDefaultDependencies(),
  );

  if (resolution === "LOGIN") {
    redirect("/login");
  }

  if (resolution === "ATIVO") {
    redirect("/");
  }

  if (resolution === "CONFIRMACAO_INVALIDA") {
    redirect("/auth/confirmacao-invalida");
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-6">
      <section className="max-w-lg text-center">
        <p className="text-sm font-medium uppercase tracking-[0.18em] text-foreground/55">
          CIFRA OS
        </p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-foreground">
          E-mail confirmado
        </h1>
        <p className="mt-4 text-base leading-7 text-foreground/70">
          Seu cadastro foi recebido e agora aguarda a liberação de acesso pelo
          setor responsável.
        </p>
      </section>
    </main>
  );
}
