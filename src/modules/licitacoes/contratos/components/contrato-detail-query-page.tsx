"use client";

import { useQuery } from "@tanstack/react-query";
import {
  QueryPageError,
  QueryPageLoading,
} from "@/core/query/query-page-state";
import { QueryRequestError } from "@/core/query/query-request";
import { contratoDetailQueryOptions } from "../contratos.queries";
import { ContratoDetailContent } from "./contrato-detail-content";

export function ContratoDetailQueryPage({ id }: { id: string }) {
  const query = useQuery(contratoDetailQueryOptions(id));
  if (query.isPending)
    return <QueryPageLoading label="Carregando detalhes do contrato" />;
  if (query.isError) {
    const status =
      query.error instanceof QueryRequestError ? query.error.status : 500;
    const message =
      status === 403
        ? "Você não possui permissão para visualizar este contrato."
        : status === 404
          ? "Contrato não encontrado."
          : query.error.message;
    return (
      <QueryPageError message={message} retry={() => void query.refetch()} />
    );
  }
  return <ContratoDetailContent {...query.data} />;
}
