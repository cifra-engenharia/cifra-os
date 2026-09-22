"use server";

import { redirect } from "next/navigation";

import type { LoginActionState } from "../services/login.service";
import { executarLogin, executarLogout } from "../services/login.service";

export async function loginAction(input: unknown): Promise<LoginActionState> {
  const { createSessionRuntime } = await import("../../session/runtime");
  const runtime = await createSessionRuntime();
  const result = await executarLogin(input, {
    signInWithPassword: (credentials) =>
      runtime.authGateway.signInWithPassword(credentials),
    resolveAccess: (claimsVerificadas) =>
      runtime.resolveAccess.execute({
        iniciarSessao: true,
        claimsVerificadas,
      }),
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
    await executarLogout(runtime.authGateway);
  } finally {
    redirect("/login");
  }
}
