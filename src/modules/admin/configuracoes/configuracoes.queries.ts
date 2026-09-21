import { queryOptions } from "@tanstack/react-query";

import { requestJson } from "@/core/query/query-request";

import type { ConfiguracoesPageData } from "./components/configuracoes-page-content";

export const configuracoesQueryKeys = {
  all: ["admin", "configuracoes"] as const,
};

export function configuracoesQueryOptions() {
  return queryOptions({
    queryKey: configuracoesQueryKeys.all,
    queryFn: () =>
      requestJson<ConfiguracoesPageData>("/api/administracao/configuracoes"),
  });
}
