import { randomUUID } from "node:crypto";

import { NextRequest, NextResponse } from "next/server";

import { getAppUrl } from "@/core/config/env-server";
import {
  type CodigoInconsistenciaVinculoAuth,
  InconsistenciaVinculoAuthError,
} from "@/modules/auth/cadastro-publico/domain/errors";
import { extractAuthenticatedCadastroIdentity } from "@/modules/auth/cadastro-publico/services/auth-identity";

type VerifiedUser = {
  id: string;
  email?: string;
  app_metadata?: Record<string, unknown>;
};

type ConfirmationSupabaseClient = {
  auth: {
    verifyOtp(input: { token_hash: string; type: "email" }): Promise<{
      data: {
        user: VerifiedUser | null;
        session: unknown | null;
      };
      error: unknown;
    }>;
    signOut(options: { scope: "local" }): Promise<{ error: unknown }>;
  };
};

type ConfirmationDependencies = {
  createSupabaseClient(): Promise<ConfirmationSupabaseClient>;
  confirmar(input: {
    authUserId: string;
    funcionarioId: string;
    requestId: string;
  }): Promise<unknown>;
  registrarInconsistencia(input: {
    requestId: string;
    codigo: CodigoInconsistenciaVinculoAuth;
  }): Promise<void>;
  appUrl: string;
  requestIdFactory(): string;
};

function redirectTo(appUrl: string, pathname: string): NextResponse {
  return NextResponse.redirect(new URL(pathname, appUrl), 303);
}

async function invalidateCurrentSession(
  supabase: ConfirmationSupabaseClient,
): Promise<void> {
  try {
    await supabase.auth.signOut({ scope: "local" });
  } catch {
    // A resposta continua fechada mesmo se o provedor não concluir o logout.
  }
}

async function auditInconsistency(
  dependencies: ConfirmationDependencies,
  requestId: string,
  codigo: CodigoInconsistenciaVinculoAuth,
): Promise<void> {
  try {
    await dependencies.registrarInconsistencia({ requestId, codigo });
  } catch {
    // A falha técnica da auditoria nunca expõe o contexto sensível ao visitante.
  }
}

export async function handleEmailConfirmation(
  request: NextRequest,
  dependencies: ConfirmationDependencies,
): Promise<NextResponse> {
  const tokenHash = request.nextUrl.searchParams.get("token_hash");
  const type = request.nextUrl.searchParams.get("type");
  const invalidRedirect = () =>
    redirectTo(dependencies.appUrl, "/auth/confirmacao-invalida");

  if (!tokenHash?.trim() || type !== "email") {
    return invalidRedirect();
  }

  const supabase = await dependencies.createSupabaseClient();
  let verification;

  try {
    verification = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: "email",
    });
  } catch {
    return invalidRedirect();
  }

  if (
    verification.error ||
    !verification.data.user ||
    !verification.data.session
  ) {
    return invalidRedirect();
  }

  const requestId = dependencies.requestIdFactory();

  try {
    const identity = extractAuthenticatedCadastroIdentity({
      sub: verification.data.user.id,
      email: verification.data.user.email,
      app_metadata: verification.data.user.app_metadata,
    });

    await dependencies.confirmar({
      authUserId: identity.authUserId,
      funcionarioId: identity.funcionarioId,
      requestId,
    });

    return redirectTo(dependencies.appUrl, "/acesso-pendente");
  } catch (error) {
    if (error instanceof InconsistenciaVinculoAuthError) {
      await auditInconsistency(dependencies, requestId, error.code);
      await invalidateCurrentSession(supabase);
      return invalidRedirect();
    }

    return redirectTo(dependencies.appUrl, "/acesso-pendente");
  }
}

async function createDefaultDependencies(): Promise<ConfirmationDependencies> {
  const [{ createSupabaseServerClient }, { createCadastroPublicoRuntime }] =
    await Promise.all([
      import("@/core/supabase/server"),
      import("@/modules/auth/cadastro-publico/services/runtime"),
    ]);
  const runtime = createCadastroPublicoRuntime();

  return {
    createSupabaseClient:
      createSupabaseServerClient as () => Promise<ConfirmationSupabaseClient>,
    confirmar: (input) => runtime.confirmarCadastroPendente.execute(input),
    registrarInconsistencia: (input) =>
      runtime.registrarInconsistenciaAuth.execute(input),
    appUrl: getAppUrl(),
    requestIdFactory: randomUUID,
  };
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  return handleEmailConfirmation(request, await createDefaultDependencies());
}
