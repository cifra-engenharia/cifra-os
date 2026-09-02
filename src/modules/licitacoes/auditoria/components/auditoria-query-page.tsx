"use client";

import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";

import { PageContainer } from "@/core/layout/page-container";
import {
  QueryPageError,
  QueryPageLoading,
} from "@/core/query/query-page-state";
import { QueryRequestError } from "@/core/query/query-request";

import { auditoriaQueryOptions } from "../auditoria.queries";
import type { AuditoriaListInput } from "../auditoria.schemas";
import { AuditoriaPageContent } from "./auditoria-page-content";

export function AuditoriaQueryPage() {
  const searchParams = useSearchParams();
  const filters = auditoriaFilters(searchParams);
  const query = useQuery(auditoriaQueryOptions(filters));

  if (query.isPending)
    return <QueryPageLoading label="Carregando auditoria de Licitações" />;
  if (query.isError) {
    const status =
      query.error instanceof QueryRequestError ? query.error.status : 500;
    if (status === 403) return <AuditoriaAccessDenied />;
    return (
      <QueryPageError
        message={query.error.message}
        retry={() => void query.refetch()}
      />
    );
  }
  return <AuditoriaPageContent {...query.data} />;
}

function AuditoriaAccessDenied() {
  return (
    <PageContainer>
      <section
        role="alert"
        className="grid min-h-80 place-items-center text-center"
      >
        <div>
          <h1 className="text-xl font-semibold text-foreground">
            Auditoria não disponível
          </h1>
          <p className="mt-2 max-w-xl text-sm text-secondary">
            Você não possui permissão para consultar a auditoria de Licitações.
          </p>
        </div>
      </section>
    </PageContainer>
  );
}

function auditoriaFilters(
  searchParams: SearchParamsReader,
): AuditoriaListInput {
  const pagina = Number(searchParams.get("pagina"));
  return {
    inicio: searchParams.get("inicio") || null,
    fim: searchParams.get("fim") || null,
    usuarioId: searchParams.get("usuarioId") || null,
    entidade: searchParams.get("entidade") || null,
    acao: searchParams.get("acao") || null,
    contratoId: searchParams.get("contratoId") || null,
    pagina: Number.isInteger(pagina) && pagina >= 1 ? pagina : 1,
  };
}

type SearchParamsReader = { get(name: string): string | null };
