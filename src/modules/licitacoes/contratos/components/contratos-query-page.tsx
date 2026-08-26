"use client";

import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";

import {
  QueryPageError,
  QueryPageLoading,
} from "@/core/query/query-page-state";

import { contratosQueryOptions } from "../contratos.queries";
import type { ContratoListInput } from "../contratos.schemas";
import { ContratosPageContent } from "./contratos-page-content";

export function ContratosQueryPage() {
  const searchParams = useSearchParams();
  const filters = contratoFilters(searchParams);
  const query = useQuery(contratosQueryOptions(filters));

  if (query.isPending) {
    return <QueryPageLoading label="Carregando contratos" />;
  }

  if (query.isError) {
    return (
      <QueryPageError
        message={query.error.message}
        retry={() => void query.refetch()}
      />
    );
  }

  return <ContratosPageContent {...query.data} />;
}

function contratoFilters(searchParams: SearchParamsReader): ContratoListInput {
  const statusValue = searchParams.get("status");
  const status =
    statusValue === "ATIVO" || statusValue === "INATIVO"
      ? statusValue
      : "TODOS";
  const situacaoValue = searchParams.get("situacao");
  const situacao = ["ATIVO", "SUSPENSO", "ENCERRADO", "RESCINDIDO"].includes(
    situacaoValue ?? "",
  )
    ? (situacaoValue as ContratoListInput["situacao"])
    : "TODAS";
  const pagina = Number(searchParams.get("pagina"));
  const statusVigenciaValue = searchParams.get("statusVigencia");
  const statusVigencia = [
    "NAO_INICIADO",
    "REGULAR",
    "A_VENCER",
    "VENCIDO",
  ].includes(statusVigenciaValue ?? "")
    ? (statusVigenciaValue as ContratoListInput["statusVigencia"])
    : "TODOS";
  const semaforoValue = searchParams.get("semaforo");
  const semaforo = ["VERDE", "AMARELO", "LARANJA", "VERMELHO"].includes(
    semaforoValue ?? "",
  )
    ? (semaforoValue as ContratoListInput["semaforo"])
    : "TODOS";

  return {
    busca: searchParams.get("busca")?.trim().slice(0, 200) ?? "",
    status,
    situacao,
    estadoId: searchParams.get("estadoId") || null,
    clienteId: searchParams.get("clienteId") || null,
    gestorId: searchParams.get("gestorId") || null,
    diretorId: searchParams.get("diretorId") || null,
    statusVigencia,
    semaforo,
    pagina: Number.isInteger(pagina) && pagina >= 1 ? pagina : 1,
  };
}

type SearchParamsReader = {
  get(name: string): string | null;
};
