import { z } from "zod";

import type { SessionAccessResult } from "../../session/session-access.service";
import type { SessionClaims } from "../../session/session-auth.gateway";

export const LOGIN_GENERIC_ERROR =
  "Não foi possível entrar. Confira os dados e tente novamente.";

const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .transform((value) => value.toLowerCase())
    .pipe(z.email()),
  senha: z.string().min(1),
});

export type LoginActionState =
  | { status: "ERRO"; mensagem: string }
  | { status: "REDIRECIONAR"; destino: "/" | "/acesso-pendente" };

type LoginDependencies = {
  signInWithPassword(input: {
    email: string;
    senha: string;
  }): Promise<SessionClaims>;
  resolveAccess(claims: SessionClaims): Promise<SessionAccessResult>;
};

type LogoutDependencies = {
  signOutCurrent(): Promise<void>;
};

export async function executarLogin(
  input: unknown,
  dependencies: LoginDependencies,
): Promise<LoginActionState> {
  let senha: string | undefined;

  try {
    const parsed = loginSchema.parse(input);
    senha = parsed.senha;
    const claims = await dependencies.signInWithPassword({
      email: parsed.email,
      senha,
    });
    const access = await dependencies.resolveAccess(claims);

    if (access.status === "AUTORIZADO") {
      return { status: "REDIRECIONAR", destino: "/" };
    }

    if (access.status === "AGUARDANDO_ACESSO") {
      return {
        status: "REDIRECIONAR",
        destino: "/acesso-pendente",
      };
    }

    return { status: "ERRO", mensagem: LOGIN_GENERIC_ERROR };
  } catch {
    return { status: "ERRO", mensagem: LOGIN_GENERIC_ERROR };
  } finally {
    senha = undefined;
  }
}

export async function executarLogout(
  dependencies: LogoutDependencies,
): Promise<void> {
  await dependencies.signOutCurrent();
}
