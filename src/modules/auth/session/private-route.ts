import type { SessionAccessResult } from "./session-access.service";

export function privateRouteDestination(
  access: SessionAccessResult,
): "/login" | "/acesso-pendente" | null {
  if (access.status === "AUTORIZADO") {
    return null;
  }

  if (access.status === "AGUARDANDO_ACESSO") {
    return "/acesso-pendente";
  }

  return "/login";
}
