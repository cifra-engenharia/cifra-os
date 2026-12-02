import { fetchWithAccessContext } from "@/modules/auth/incorporacao/fetch-with-access-context";
import { queryOptions } from "@tanstack/react-query";
import { requestJson } from "@/core/query/query-request";
import { withCorrelationId } from "@/core/http/correlation-message";
import type {
  PendenciaData,
  PendenciaDetailData,
} from "./pendencias.presentation";
import type { PendenciaListInput } from "./pendencias.schemas";

export const pendenciaKeys = ["admin", "pendencias"] as const;
export type ResponsibleOption = { id: string; nome: string };
export type PendenciasPageData = {
  items: PendenciaData[];
  total: number;
  pagina: number;
  totalPages: number;
  filters: PendenciaListInput;
  references: { modulos: string[]; responsaveis: ResponsibleOption[] };
  capabilities: { resolver: boolean; reconciliar?: boolean };
};
export function pendenciasQueryOptions(params: string) {
  return queryOptions({
    queryKey: [...pendenciaKeys, "list", params],
    queryFn: () =>
      requestJson<PendenciasPageData>(
        `/api/administracao/pendencias${params ? `?${params}` : ""}`,
      ),
  });
}
export function pendenciaDetailOptions(id: string) {
  return queryOptions({
    queryKey: [...pendenciaKeys, "detail", id],
    queryFn: () =>
      requestJson<PendenciaDetailData>(`/api/administracao/pendencias/${id}`),
  });
}
export const responsibleOptions = queryOptions({
  queryKey: [...pendenciaKeys, "responsaveis"],
  queryFn: () =>
    requestJson<ResponsibleOption[]>(
      "/api/administracao/pendencias/responsaveis",
    ),
  staleTime: 0,
});
export class PendenciaRequestError extends Error {
  constructor(
    message: string,
    readonly successorId?: string,
  ) {
    super(message);
  }
}
export async function mutatePendencia(
  id: string,
  body: Record<string, unknown>,
) {
  const response = await fetchWithAccessContext(`/api/administracao/pendencias/${id}`, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok)
    throw new PendenciaRequestError(
      withCorrelationId(
        data?.mensagem ?? "Não foi possível concluir a operação.",
        data?.correlationId,
      ),
      data?.successorId,
    );
  return data as { id: string; versao: number };
}
