import { fetchWithAccessContext } from "@/modules/auth/incorporacao/fetch-with-access-context";
import { withCorrelationId } from "@/core/http/correlation-message";

export class QueryRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "QueryRequestError";
  }
}

export async function requestJson<T>(url: string): Promise<T> {
  const response = await fetchWithAccessContext(url, {
    method: "GET",
    credentials: "same-origin",
    headers: { Accept: "application/json" },
  });

  const body = (await response.json().catch(() => null)) as {
    mensagem?: unknown;
    correlationId?: unknown;
  } | null;

  if (!response.ok) {
    const message =
      typeof body?.mensagem === "string"
        ? body.mensagem
        : "Não foi possível carregar os dados.";
    throw new QueryRequestError(
      withCorrelationId(message, body?.correlationId),
      response.status,
    );
  }

  return body as T;
}
