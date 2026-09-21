"use client";

import { useQuery } from "@tanstack/react-query";

import {
  QueryPageError,
  QueryPageLoading,
} from "@/core/query/query-page-state";

import { configuracoesQueryOptions } from "../configuracoes.queries";
import { ConfiguracoesPageContent } from "./configuracoes-page-content";

export function ConfiguracoesQueryPage() {
  const query = useQuery(configuracoesQueryOptions());
  if (query.isPending) {
    return <QueryPageLoading label="Carregando configurações" />;
  }
  if (query.isError) {
    return (
      <QueryPageError
        message={query.error.message}
        retry={() => void query.refetch()}
      />
    );
  }
  return <ConfiguracoesPageContent {...query.data} />;
}
