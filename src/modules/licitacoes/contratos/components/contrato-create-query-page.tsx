"use client";

import { useQuery } from "@tanstack/react-query";
import {
  QueryPageError,
  QueryPageLoading,
} from "@/core/query/query-page-state";
import { contratoCreationQueryOptions } from "../contratos.queries";
import { ContratoCreateContent } from "./contrato-create-content";

export function ContratoCreateQueryPage() {
  const query = useQuery(contratoCreationQueryOptions());
  if (query.isPending)
    return <QueryPageLoading label="Carregando cadastro de contrato" />;
  if (query.isError)
    return (
      <QueryPageError
        message={query.error.message}
        retry={() => void query.refetch()}
      />
    );
  return <ContratoCreateContent {...query.data} />;
}
