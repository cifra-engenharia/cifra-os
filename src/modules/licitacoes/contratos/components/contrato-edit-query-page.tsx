"use client";
import { useQuery } from "@tanstack/react-query";
import {
  QueryPageError,
  QueryPageLoading,
} from "@/core/query/query-page-state";
import { contratoEditQueryOptions } from "../contratos.queries";
import { ContratoEditContent } from "./contrato-edit-content";
export function ContratoEditQueryPage({ id }: { id: string }) {
  const query = useQuery(contratoEditQueryOptions(id));
  if (query.isPending)
    return <QueryPageLoading label="Carregando edição do contrato" />;
  if (query.isError)
    return (
      <QueryPageError
        message={query.error.message}
        retry={() => void query.refetch()}
      />
    );
  return <ContratoEditContent {...query.data} />;
}
