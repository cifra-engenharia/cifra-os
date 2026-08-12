"use client";

import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";

import {
  QueryPageError,
  QueryPageLoading,
} from "@/core/query/query-page-state";

import { cargosQueryOptions } from "../cargos.queries";
import type { CargoListInput } from "../cargos.schemas";
import { CargosPageContent } from "./cargos-page-content";

export function CargosQueryPage() {
  const searchParams = useSearchParams();
  const filters = cargoFilters(searchParams);
  const query = useQuery(cargosQueryOptions(filters));

  if (query.isPending) {
    return <QueryPageLoading label="Carregando cargos" />;
  }

  if (query.isError) {
    return (
      <QueryPageError
        message={query.error.message}
        retry={() => void query.refetch()}
      />
    );
  }

  return <CargosPageContent {...query.data} />;
}

function cargoFilters(searchParams: SearchParamsReader): CargoListInput {
  const statusValue = searchParams.get("status");
  const status =
    statusValue === "ATIVO" || statusValue === "INATIVO"
      ? statusValue
      : "TODOS";
  const pagina = Number(searchParams.get("pagina"));
  return {
    busca: searchParams.get("busca")?.trim().slice(0, 150) ?? "",
    status,
    pagina: Number.isInteger(pagina) && pagina >= 1 ? pagina : 1,
  };
}

type SearchParamsReader = {
  get(name: string): string | null;
};
