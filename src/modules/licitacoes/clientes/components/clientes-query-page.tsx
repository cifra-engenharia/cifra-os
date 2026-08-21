"use client";

import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";

import {
  QueryPageError,
  QueryPageLoading,
} from "@/core/query/query-page-state";

import { clientesQueryOptions } from "../clientes.queries";
import type { ClienteListInput } from "../clientes.schemas";
import { ClientesPageContent } from "./clientes-page-content";

export function ClientesQueryPage() {
  const searchParams = useSearchParams();
  const filters = clienteFilters(searchParams);
  const query = useQuery(clientesQueryOptions(filters));

  if (query.isPending) {
    return <QueryPageLoading label="Carregando clientes" />;
  }

  if (query.isError) {
    return (
      <QueryPageError
        message={query.error.message}
        retry={() => void query.refetch()}
      />
    );
  }

  return <ClientesPageContent {...query.data} />;
}

function clienteFilters(searchParams: SearchParamsReader): ClienteListInput {
  const statusValue = searchParams.get("status");
  const status =
    statusValue === "ATIVO" || statusValue === "INATIVO"
      ? statusValue
      : "TODOS";
  const pagina = Number(searchParams.get("pagina"));
  return {
    busca: searchParams.get("busca")?.trim().slice(0, 200) ?? "",
    status,
    pagina: Number.isInteger(pagina) && pagina >= 1 ? pagina : 1,
  };
}

type SearchParamsReader = {
  get(name: string): string | null;
};
