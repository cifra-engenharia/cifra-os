"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { randomUUID } from "node:crypto";

import type { LoginActionState } from "../services/login.service";
import { executarLogin, executarLogout } from "../services/login.service";

export async function loginAction(input: unknown): Promise<LoginActionState> {
  const requestId = randomUUID();
  const { createSessionRuntime } = await import("../../session/runtime");
  const runtime = await createSessionRuntime();
  const { registrarUltimoLogin } = await import("../ultimo-login.runtime");
  const result = await executarLogin(input, {
    registrarUltimoLogin: (usuarioId) =>
      registrarUltimoLogin(usuarioId, requestId),
    signInWithPassword: (credentials) =>
      runtime.authGateway.signInWithPassword(credentials),
    resolveAccess: (claimsVerificadas) =>
      runtime.resolveAccess.execute({
        iniciarSessao: true,
        claimsVerificadas,
      }),
    signInWithTemporaryPassword: async ({ email, senha }) => {
      const { extractCadastroPublicoRequestIp } =
        await import("../../cadastro-publico/http/request-ip");
      const { createTemporaryPasswordRuntime } =
        await import("../../senha-temporaria/runtime");
      const { authenticateWithTemporaryPassword } =
        await import("../../senha-temporaria/temporary-password.auth.gateway");
      const ip = extractCadastroPublicoRequestIp(await headers());
      const { createAdminTransferRuntime } =
        await import("@/modules/admin/substituicao-admin/runtime");
      const candidate = createAdminTransferRuntime();
      if (await candidate.hasCandidateEmail(email)) {
        const identity = await candidate.consume({
          email,
          password: senha,
          ip,
        });
        const { adminTransferFetch } =
          await import("@/modules/admin/substituicao-admin/substituicao-admin.auth.gateway");
        const claims = await authenticateWithTemporaryPassword(
          identity,
          adminTransferFetch,
        );
        await candidate.bindSession(identity, claims);
        return claims;
      }
      const identity = await createTemporaryPasswordRuntime().service.consume({
        email,
        password: senha,
        ip,
        requestId,
      });
      return authenticateWithTemporaryPassword(identity);
    },
  });

  if (result.status === "REDIRECIONAR") {
    redirect(result.destino);
  }

  return result;
}

export async function logoutAction(): Promise<never> {
  const { createSessionRuntime } = await import("../../session/runtime");
  const runtime = await createSessionRuntime();

  try {
    await executarLogout(
      runtime.authGateway,
      runtime.revokeCurrentApplicationSession,
    );
  } finally {
    redirect("/login");
  }
}
