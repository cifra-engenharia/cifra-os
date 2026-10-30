import type { SessionAccessResult } from "./session-access.service";

export function privateRouteDestination(
  access: SessionAccessResult,
):
  | "/login"
  | "/acesso-pendente"
  | "/trocar-senha-obrigatoria"
  | "/assumir-administracao"
  | null {
  if (access.status === "CANDIDATURA_ADMIN") return "/assumir-administracao";
  if (access.status === "AUTORIZADO") {
    return null;
  }

  if (access.status === "AGUARDANDO_ACESSO") {
    return "/acesso-pendente";
  }

  if (access.status === "TROCA_SENHA_OBRIGATORIA") {
    return "/trocar-senha-obrigatoria";
  }

  return "/login";
}
