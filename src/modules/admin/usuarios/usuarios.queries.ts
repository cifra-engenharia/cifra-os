import { keepPreviousData, queryOptions } from "@tanstack/react-query";

import { requestJson } from "@/core/query/query-request";

import type { UsuarioListInput } from "./usuarios.schemas";
import type { UsuariosPageData } from "./components/usuarios-page-content";

export const usuarioQueryKeys = {
  all: ["admin", "usuarios"] as const,
  list: (filters: UsuarioListInput) =>
    [...usuarioQueryKeys.all, "list", filters] as const,
  detail: (id: string) => [...usuarioQueryKeys.all, "detail", id] as const,
};

export function usuariosQueryOptions(filters: UsuarioListInput) {
  return queryOptions({
    queryKey: usuarioQueryKeys.list(filters),
    queryFn: () => requestJson<UsuariosPageData>(usuariosQueryUrl(filters)),
    placeholderData: keepPreviousData,
  });
}

export type UsuarioDetailData = {
  capabilities: {
    redefinirSenha: boolean;
    editarTelefoneFuncional?: boolean;
  };
  id: string;
  email: string;
  telefoneFuncional?: string | null;
  versao?: number;
  tipo: "REGULAR" | "ADMIN";
  status: "AGUARDANDO_ACESSO" | "ATIVO" | "INATIVO";
  funcionario: { id: string; nome: string } | null;
  perfis: Array<{
    id: string;
    nome: string;
    ativo: boolean;
    permissoes: string[];
  }>;
  permissoesEfetivas: string[];
  ultimoLogin: string | null;
  senhaTemporaria: {
    status: string;
    expiraEm: string;
    usadaEm: string | null;
    invalidadaEm: string | null;
    tentativasFalhas: number;
  } | null;
  historico: Array<{
    id: string;
    incorporado?: string;
    executor?: string;
    modulo: string;
    acao: string;
    createdAt: string;
  }>;
};

export function usuarioDetailQueryOptions(id: string) {
  return queryOptions({
    queryKey: usuarioQueryKeys.detail(id),
    queryFn: () =>
      requestJson<UsuarioDetailData>(`/api/administracao/usuarios/${id}`),
  });
}

function usuariosQueryUrl(filters: UsuarioListInput) {
  const params = new URLSearchParams();
  if (filters.busca) params.set("busca", filters.busca);
  if (filters.status !== "TODOS") params.set("status", filters.status);
  if (filters.tipo !== "TODOS") params.set("tipo", filters.tipo);
  if (filters.perfilId) params.set("perfilId", filters.perfilId);
  if (filters.funcionarioId) params.set("funcionarioId", filters.funcionarioId);
  if (filters.pagina !== 1) params.set("pagina", String(filters.pagina));
  const query = params.toString();
  return `/api/administracao/usuarios${query ? `?${query}` : ""}`;
}
