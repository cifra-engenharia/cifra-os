import { keepPreviousData, queryOptions } from "@tanstack/react-query";

import { requestJson } from "@/core/query/query-request";

import type { UsuarioListInput } from "./usuarios.schemas";
import type { UsuariosPageData } from "./components/usuarios-page-content";

export const usuarioQueryKeys = {
  all: ["admin", "usuarios"] as const,
  list: (filters: UsuarioListInput) => [...usuarioQueryKeys.all, "list", filters] as const,
};

export function usuariosQueryOptions(filters: UsuarioListInput) {
  return queryOptions({
    queryKey: usuarioQueryKeys.list(filters),
    queryFn: () => requestJson<UsuariosPageData>(usuariosQueryUrl(filters)),
    placeholderData: keepPreviousData,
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
