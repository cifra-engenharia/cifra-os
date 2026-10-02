import type { StatusUsuario, TipoUsuario } from "@/generated/prisma/client";

export const displayNome = (nome: string) => nome.trim().replace(/\s+/gu, " ");
export const normalizeNome = (nome: string) => displayNome(nome).toLowerCase();

export function statusComPerfil(
  tipo: TipoUsuario,
  status: StatusUsuario,
  temPerfilAtivo: boolean,
): StatusUsuario {
  if (tipo === "ADMIN" || status === "INATIVO") return status;
  return temPerfilAtivo ? "ATIVO" : "AGUARDANDO_ACESSO";
}
