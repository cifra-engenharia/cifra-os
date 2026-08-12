import { keepPreviousData, queryOptions } from "@tanstack/react-query";

import { requestJson } from "@/core/query/query-request";

import type {
  CargoCapabilities,
  CargosPageData,
} from "./components/cargos-page-content";
import type { CargoListInput } from "./cargos.schemas";

export type CargosQueryData = CargosPageData & {
  capabilities: CargoCapabilities;
};

export const cargoQueryKeys = {
  all: ["rh", "cargos"] as const,
  list: (filters: CargoListInput) =>
    [...cargoQueryKeys.all, "list", filters] as const,
};

export function cargosQueryOptions(filters: CargoListInput) {
  return queryOptions({
    queryKey: cargoQueryKeys.list(filters),
    queryFn: () => requestJson<CargosQueryData>(cargoQueryUrl(filters)),
    placeholderData: keepPreviousData,
  });
}

function cargoQueryUrl(filters: CargoListInput) {
  const params = new URLSearchParams();
  if (filters.busca) params.set("busca", filters.busca);
  if (filters.status !== "TODOS") params.set("status", filters.status);
  if (filters.pagina !== 1) params.set("pagina", String(filters.pagina));
  const query = params.toString();
  return `/api/rh-dp/cargos${query ? `?${query}` : ""}`;
}
