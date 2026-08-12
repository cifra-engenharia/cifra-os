"use client";

import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";

import {
  QueryPageError,
  QueryPageLoading,
} from "@/core/query/query-page-state";

import { funcionariosQueryOptions } from "../funcionarios.queries";
import type { FuncionarioListInput } from "../funcionarios.schemas";
import { FuncionariosPageContent } from "./funcionarios-page-content";

export function FuncionariosQueryPage() {
  const searchParams = useSearchParams();
  const filters = funcionarioFilters(searchParams);
  const query = useQuery(funcionariosQueryOptions(filters));

  if (query.isPending) {
    return <QueryPageLoading label="Carregando funcionários" />;
  }

  if (query.isError) {
    return (
      <QueryPageError
        message={query.error.message}
        retry={() => void query.refetch()}
      />
    );
  }

  return <FuncionariosPageContent {...query.data} />;
}

function funcionarioFilters(
  searchParams: SearchParamsReader,
): FuncionarioListInput {
  const situationValue = searchParams.get("situacao");
  const situacao =
    situationValue === "ATIVO" || situationValue === "SEM_VINCULO_ATIVO"
      ? situationValue
      : "TODOS";
  const pagina = Number(searchParams.get("pagina"));
  return {
    busca: searchParams.get("busca")?.trim().slice(0, 150) ?? "",
    situacao,
    cargoId: searchParams.get("cargoId") || null,
    contratoId: searchParams.get("contratoId") || null,
    pagina: Number.isInteger(pagina) && pagina >= 1 ? pagina : 1,
  };
}

type SearchParamsReader = {
  get(name: string): string | null;
};
