import { z } from "zod";

import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";

const PRIVATE_RESPONSE_HEADERS = {
  "Cache-Control": "private, no-store",
} as const;

export function privateApiJson<T>(data: T, init?: ResponseInit) {
  return Response.json(data, {
    ...init,
    headers: { ...PRIVATE_RESPONSE_HEADERS, ...init?.headers },
  });
}

export function privateApiError(error: unknown) {
  if (error instanceof AuthorizationError) {
    const status = error.code === "AUTHENTICATION_REQUIRED" ? 401 : 403;
    return privateApiJson(
      {
        mensagem:
          status === 401
            ? "Autenticação necessária."
            : "Acesso não autorizado.",
      },
      { status },
    );
  }

  if (error instanceof z.ZodError) {
    return privateApiJson(
      { mensagem: "Revise os filtros informados." },
      { status: 400 },
    );
  }

  return privateApiJson(
    { mensagem: "Não foi possível carregar os dados." },
    { status: 500 },
  );
}
