import "server-only";

import { CadastroPublicoError } from "../domain/errors";
import { normalizeIp } from "../security/normalization";

type RequestHeaders = Pick<Headers, "get">;

function firstAddress(value: string | null): string | null {
  const first = value?.split(",", 1)[0]?.trim();
  return first || null;
}

export function extractCadastroPublicoRequestIp(
  headers: RequestHeaders,
): string {
  const candidate =
    firstAddress(headers.get("x-vercel-forwarded-for")) ??
    firstAddress(headers.get("x-forwarded-for")) ??
    firstAddress(headers.get("x-real-ip"));

  if (!candidate) {
    throw new CadastroPublicoError("ENTRADA_INVALIDA");
  }

  return normalizeIp(candidate);
}
