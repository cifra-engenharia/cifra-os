import { queryOptions } from "@tanstack/react-query";

import { requestJson } from "@/core/query/query-request";

export type FaixaVigenciaItem = {
  id: string;
  ordem: number;
  diasMin: number;
  diasMax: number | null;
  statusVigencia: "NAO_INICIADO" | "REGULAR" | "A_VENCER" | "VENCIDO";
  semaforo: "VERDE" | "AMARELO" | "LARANJA" | "VERMELHO";
  ativo: boolean;
  versao: number;
};

export type VigenciaQueryData = {
  faixas: FaixaVigenciaItem[];
  configuracao: {
    status: "VAZIA" | "INVALIDA" | "VALIDA";
    problemas: string[];
  };
  canEdit: boolean;
};

export const vigenciaQueryKeys = {
  all: ["licitacoes", "configuracoes-vigencia"] as const,
};

export function vigenciaQueryOptions() {
  return queryOptions({
    queryKey: vigenciaQueryKeys.all,
    queryFn: () =>
      requestJson<VigenciaQueryData>("/api/licitacoes/configuracoes-vigencia"),
  });
}
