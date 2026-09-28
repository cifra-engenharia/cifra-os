import { z } from "zod";

import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";

const PRIVATE_RESPONSE_HEADERS = {
  "Cache-Control": "private, no-store",
} as const;

export function privateApiJson<T>(data: T, init?: ResponseInit) {
  const headers = new Headers(PRIVATE_RESPONSE_HEADERS);
  new Headers(init?.headers).forEach((value, key) => headers.set(key, value));
  return Response.json(data, {
    ...init,
    headers,
  });
}

export function privateApiError(error: unknown, correlationId?: string) {
  const response = (mensagem: string, status: number) =>
    privateApiJson(
      { mensagem, ...(correlationId ? { correlationId } : {}) },
      {
        status,
        ...(correlationId
          ? { headers: { "X-Correlation-ID": correlationId } }
          : {}),
      },
    );
  if (error instanceof AuthorizationError) {
    const status = error.code === "AUTHENTICATION_REQUIRED" ? 401 : 403;
    return response(
      status === 401 ? "Autenticação necessária." : "Acesso não autorizado.",
      status,
    );
  }

  if (error instanceof z.ZodError) {
    return response("Revise os filtros informados.", 400);
  }

  return response("Não foi possível carregar os dados.", 500);
}
