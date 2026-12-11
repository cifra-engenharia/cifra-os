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
  | {
      status: "REDIRECIONAR";
      destino:
        | "/portais"
        | "/acesso-pendente"
        | "/trocar-senha-obrigatoria"
        | "/assumir-administracao";
    };

type LoginDependencies = {
  registrarUltimoLogin(usuarioId: string): Promise<void>;
  signInWithPassword(input: {
    email: string;
    senha: string;
  }): Promise<SessionClaims>;
  resolveAccess(claims: SessionClaims): Promise<SessionAccessResult>;
  signInWithTemporaryPassword?(input: {
    email: string;
    senha: string;
  }): Promise<SessionClaims>;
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
    let claims: SessionClaims;
    try {
      claims = await dependencies.signInWithPassword({
        email: parsed.email,
        senha,
      });
    } catch {
      if (!dependencies.signInWithTemporaryPassword) throw new Error();
      claims = await dependencies.signInWithTemporaryPassword({
        email: parsed.email,
        senha,
      });
    }
    const access = await dependencies.resolveAccess(claims);

    if (access.status === "CANDIDATURA_ADMIN") {
      return { status: "REDIRECIONAR", destino: "/assumir-administracao" };
    }

    if (access.status === "AUTORIZADO") {
      await dependencies.registrarUltimoLogin(access.usuarioId);
      return { status: "REDIRECIONAR", destino: "/portais" };
    }

    if (access.status === "AGUARDANDO_ACESSO") {
      return {
        status: "REDIRECIONAR",
        destino: "/acesso-pendente",
      };
    }

    if (access.status === "TROCA_SENHA_OBRIGATORIA") {
      return { status: "REDIRECIONAR", destino: "/trocar-senha-obrigatoria" };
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
  revokeCurrentSession?: () => Promise<void>,
): Promise<void> {
  try {
    await revokeCurrentSession?.();
  } finally {
    await dependencies.signOutCurrent();
  }
}
