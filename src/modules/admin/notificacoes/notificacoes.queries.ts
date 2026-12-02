import { fetchWithAccessContext } from "@/modules/auth/incorporacao/fetch-with-access-context";
import { queryOptions } from "@tanstack/react-query";
import { requestJson } from "@/core/query/query-request";
import { withCorrelationId } from "@/core/http/correlation-message";
import type { NotificacaoData } from "./notificacoes.presentation";
import type { NotificacaoListInput } from "./notificacoes.schemas";
export const notificacaoKeys = ["admin", "notificacoes"] as const;
type PageData = {
  items: NotificacaoData[];
  total: number;
  pagina: number;
  totalPages: number;
  filters: NotificacaoListInput;
};
export function notificacoesQueryOptions(params: string) {
  return queryOptions({
    queryKey: [...notificacaoKeys, "list", params],
    queryFn: () =>
      requestJson<PageData>(`/api/notificacoes${params ? `?${params}` : ""}`),
    staleTime: 0,
  });
}
export const notificacaoCountOptions = queryOptions({
  queryKey: [...notificacaoKeys, "count"],
  queryFn: () => requestJson<{ novas: number }>("/api/notificacoes/contador"),
  staleTime: 0,
  refetchOnWindowFocus: true,
});
export async function mutateNotificacao(id: string, acao: "LER" | "ARQUIVAR") {
  const response = await fetchWithAccessContext(`/api/notificacoes/${id}`, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ acao }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok)
    throw new Error(
      withCorrelationId(
        typeof data?.mensagem === "string"
          ? data.mensagem
          : "Não foi possível atualizar a notificação.",
        data?.correlationId,
      ),
    );
}
