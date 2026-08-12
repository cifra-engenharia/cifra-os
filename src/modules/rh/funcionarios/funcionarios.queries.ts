import { keepPreviousData, queryOptions } from "@tanstack/react-query";

import { requestJson } from "@/core/query/query-request";

import type {
  FuncionarioCapabilities,
  FuncionariosPageData,
} from "./components/funcionarios-page-content";
import type { FuncionarioListInput } from "./funcionarios.schemas";

export type FuncionariosQueryData = FuncionariosPageData & {
  capabilities: FuncionarioCapabilities;
};

export const funcionarioQueryKeys = {
  all: ["rh", "funcionarios"] as const,
  list: (filters: FuncionarioListInput) =>
    [...funcionarioQueryKeys.all, "list", filters] as const,
};

export function funcionariosQueryOptions(filters: FuncionarioListInput) {
  return queryOptions({
    queryKey: funcionarioQueryKeys.list(filters),
    queryFn: () =>
      requestJson<FuncionariosQueryData>(funcionariosQueryUrl(filters)),
    placeholderData: keepPreviousData,
  });
}

function funcionariosQueryUrl(filters: FuncionarioListInput) {
  const params = new URLSearchParams();
  if (filters.busca) params.set("busca", filters.busca);
  if (filters.situacao !== "TODOS") params.set("situacao", filters.situacao);
  if (filters.cargoId) params.set("cargoId", filters.cargoId);
  if (filters.contratoId) params.set("contratoId", filters.contratoId);
  if (filters.pagina !== 1) params.set("pagina", String(filters.pagina));
  const query = params.toString();
  return `/api/rh-dp/funcionarios${query ? `?${query}` : ""}`;
}
