import { keepPreviousData, queryOptions } from "@tanstack/react-query";

import { requestJson } from "@/core/query/query-request";

import type { AuditoriaListInput } from "./auditoria.schemas";

export type AuditJsonValue =
  | string
  | number
  | boolean
  | null
  | AuditJsonValue[]
  | { [key: string]: AuditJsonValue };

export type AuditoriaEvent = {
  id: string;
  entidade: string;
  entidadeId: string;
  acao: string;
  dadosAnteriores: AuditJsonValue;
  dadosNovos: AuditJsonValue;
  camposAlterados: AuditJsonValue;
  requestId: string | null;
  versaoEntidade: number | null;
  createdAt: string;
  usuario: { id: string; nome: string; email: string } | null;
  usuarioIncorporadoEmail?: string | null;
};

export type AuditoriaQueryData = {
  items: AuditoriaEvent[];
  total: number;
  pagina: number;
  totalPages: number;
  filters: AuditoriaListInput;
  references: {
    usuarios: Array<{ id: string; nome: string; email: string }>;
    entidades: string[];
    acoes: string[];
    contratos: Array<{
      id: string;
      codigo: string | null;
      nomeFantasia: string | null;
    }>;
  };
  canViewFinancial: boolean;
};

export const auditoriaQueryKeys = {
  all: ["licitacoes", "auditoria"] as const,
  list: (filters: AuditoriaListInput) =>
    [...auditoriaQueryKeys.all, "list", filters] as const,
};

export function auditoriaQueryOptions(filters: AuditoriaListInput) {
  return queryOptions({
    queryKey: auditoriaQueryKeys.list(filters),
    queryFn: () => requestJson<AuditoriaQueryData>(auditoriaUrl(filters)),
    placeholderData: keepPreviousData,
  });
}

function auditoriaUrl(filters: AuditoriaListInput) {
  const params = new URLSearchParams();
  if (filters.inicio) params.set("inicio", filters.inicio);
  if (filters.fim) params.set("fim", filters.fim);
  if (filters.usuarioId) params.set("usuarioId", filters.usuarioId);
  if (filters.entidade) params.set("entidade", filters.entidade);
  if (filters.acao) params.set("acao", filters.acao);
  if (filters.contratoId) params.set("contratoId", filters.contratoId);
  if (filters.pagina !== 1) params.set("pagina", String(filters.pagina));
  const query = params.toString();
  return `/api/licitacoes/auditoria${query ? `?${query}` : ""}`;
}
