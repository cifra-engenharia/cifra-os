import { keepPreviousData, queryOptions } from "@tanstack/react-query";

import { requestJson } from "@/core/query/query-request";

import type {
  ClienteCapabilities,
  ClientesPageData,
} from "./components/clientes-page-content";
import type { ClienteListInput } from "./clientes.schemas";

export type ClientesQueryData = ClientesPageData & {
  capabilities: ClienteCapabilities;
};

export const clienteQueryKeys = {
  all: ["licitacoes", "clientes"] as const,
  list: (filters: ClienteListInput) =>
    [...clienteQueryKeys.all, "list", filters] as const,
};

export function clientesQueryOptions(filters: ClienteListInput) {
  return queryOptions({
    queryKey: clienteQueryKeys.list(filters),
    queryFn: () => requestJson<ClientesQueryData>(clienteQueryUrl(filters)),
    placeholderData: keepPreviousData,
  });
}

function clienteQueryUrl(filters: ClienteListInput) {
  const params = new URLSearchParams();
  if (filters.busca) params.set("busca", filters.busca);
  if (filters.status !== "TODOS") params.set("status", filters.status);
  if (filters.pagina !== 1) params.set("pagina", String(filters.pagina));
  const query = params.toString();
  return `/api/licitacoes/clientes${query ? `?${query}` : ""}`;
}
