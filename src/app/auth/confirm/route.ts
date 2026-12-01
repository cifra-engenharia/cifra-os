import { randomUUID } from "node:crypto";

import { NextRequest, NextResponse } from "next/server";

import {
  getAppUrl,
  isBasicPortalsSignupEnabled,
} from "@/core/config/env-server";
import {
  type CodigoInconsistenciaVinculoAuth,
  InconsistenciaVinculoAuthError,
} from "@/modules/auth/cadastro-publico/domain/errors";
import {
  browserProofCookie,
  confirmationReceiptCookie,
  confirmationReceiptTtlSeconds,
  readBrowserProof,
  signConfirmationReceipt,
} from "@/modules/auth/cadastro-publico/security/browser-proof";
import type { ConfirmarCadastroPendenteInput } from "@/modules/auth/cadastro-publico/domain/types";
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
        session: { access_token?: string } | null;
      };
      error: unknown;
    }>;
    signOut(options: { scope: "local" }): Promise<{ error: unknown }>;
  };
};

type ConfirmationDependencies = {
  createSupabaseClient(): Promise<ConfirmationSupabaseClient>;
  confirmar(input: ConfirmarCadastroPendenteInput): Promise<unknown>;
  registrarInconsistencia(input: {
    requestId: string;
    codigo: CodigoInconsistenciaVinculoAuth;
  }): Promise<void>;
  appUrl: string;
  lerProvaNavegador?(value: string | undefined): string | undefined;
  emitirReciboNaConfirmacao?: boolean;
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
  const cadastroPendenteId = request.nextUrl.searchParams.get("cadastro");
  const invalidRedirect = () =>
    redirectTo(dependencies.appUrl, "/auth/confirmacao-invalida");

  if (!tokenHash?.trim() || type !== "email") {
    return invalidRedirect();
  }

  if (
    cadastroPendenteId &&
    dependencies.lerProvaNavegador?.(
      request.cookies.get(browserProofCookie)?.value,
    ) !== cadastroPendenteId
  ) {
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
  let confirmationReceipt: string | undefined;
  let preservarRecibo = dependencies.emitirReciboNaConfirmacao === true;

  try {
    const identity = extractAuthenticatedCadastroIdentity({
      sub: verification.data.user.id,
      email: verification.data.user.email,
      app_metadata: verification.data.user.app_metadata,
    });

    if (cadastroPendenteId && identity.funcionarioId === null) {
      confirmationReceipt = signConfirmationReceipt(
        cadastroPendenteId,
        identity.authUserId,
        verification.data.session.access_token,
      );
    }

    await dependencies.confirmar({
      ...identity,
      requestId,
      ...(cadastroPendenteId ? { cadastroPendenteId } : {}),
    });
  } catch (error) {
    if (error instanceof InconsistenciaVinculoAuthError) {
      await auditInconsistency(dependencies, requestId, error.code);
      await invalidateCurrentSession(supabase);
      return invalidRedirect();
    }

    preservarRecibo = true;
  }

  const response = redirectTo(dependencies.appUrl, "/acesso-pendente");
  if (confirmationReceipt && preservarRecibo) {
    response.cookies.set(confirmationReceiptCookie, confirmationReceipt, {
      httpOnly: true,
      sameSite: "lax",
      secure: new URL(dependencies.appUrl).protocol === "https:",
      path: "/acesso-pendente",
      maxAge: confirmationReceiptTtlSeconds,
    });
  }
  return response;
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
    lerProvaNavegador: readBrowserProof,
    emitirReciboNaConfirmacao: isBasicPortalsSignupEnabled(),
    requestIdFactory: randomUUID,
  };
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  return handleEmailConfirmation(request, await createDefaultDependencies());
}
