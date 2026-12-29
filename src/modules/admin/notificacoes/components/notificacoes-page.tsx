"use client";
import { IconArchive, IconMailOpened } from "@tabler/icons-react";
import { LoadingLabel } from "@/components/ui/loading-indicator";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { PageContainer } from "@/core/layout/page-container";
import {
  QueryPageError,
  QueryPageLoading,
} from "@/core/query/query-page-state";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import {
  mutateNotificacao,
  notificacaoKeys,
  notificacoesQueryOptions,
} from "../notificacoes.queries";

const actionClass =
  "inline-flex min-h-11 cursor-pointer items-center justify-center rounded-xl border border-border-strong bg-surface px-4 text-sm font-semibold text-foreground hover:bg-surface-strong focus-visible:outline-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-50";
const labels = { NOVA: "Nova", LIDA: "Lida", ARQUIVADA: "Arquivada" };
const formatDate = (value: string) =>
  new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(value));
export function NotificacoesPage() {
  const router = useRouter(),
    search = useSearchParams(),
    client = useQueryClient();
  const params = new URLSearchParams();
  for (const key of ["status", "pagina"]) {
    const value = search.get(key);
    if (value) params.set(key, value);
  }
  const query = useQuery(notificacoesQueryOptions(params.toString()));
  const mutation = useMutation({
    mutationFn: ({ id, acao }: { id: string; acao: "LER" | "ARQUIVAR" }) =>
      mutateNotificacao(id, acao),
    onSuccess: async (_data, variables) => {
      toast.success(
        variables.acao === "LER"
          ? "Notificação marcada como lida."
          : "Notificação arquivada.",
      );
      await client.invalidateQueries({ queryKey: notificacaoKeys });
    },
    onError: (error) => toast.error(error.message),
  });
  if (query.isPending)
    return <QueryPageLoading label="Carregando notificações" />;
  if (query.isError)
    return (
      <div role="alert">
        <QueryPageError
          message={query.error.message}
          retry={() => void query.refetch()}
        />
      </div>
    );
  const data = query.data;
  function filter(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = String(
      new FormData(event.currentTarget).get("status") ?? "TODAS",
    );
    router.push(
      value === "TODAS" ? "/notificacoes" : `/notificacoes?status=${value}`,
    );
  }
  function paginate(pagina: number) {
    const next = new URLSearchParams(params);
    next.set("pagina", String(pagina));
    router.push(`/notificacoes?${next}`);
  }
  return (
    <PageContainer>
      <header>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Notificações
          </h1>{" "}
          <button
            type="button"
            className={actionClass}
            disabled={query.isFetching}
            onClick={() =>
              void client.invalidateQueries({ queryKey: notificacaoKeys })
            }
          >
            {query.isFetching && !mutation.isPending ? (
              <LoadingLabel>Atualizar</LoadingLabel>
            ) : (
              "Atualizar"
            )}
          </button>
        </div>
        <p className="mt-1 text-sm text-muted">
          Marque os avisos como lidos antes de arquivá-los.
        </p>
      </header>
      <form
        key={data.filters.status ?? "TODAS"}
        onSubmit={filter}
        className="flex flex-wrap items-end gap-3 rounded-2xl border border-border bg-surface p-4"
      >
        <div className="min-w-36 flex-1 sm:max-w-56">
          <label
            htmlFor="notificacao-status"
            className="mb-1 block text-sm font-medium"
          >
            Status
          </label>
          <Select name="status" defaultValue={data.filters.status ?? "TODAS"}>
            <SelectTrigger id="notificacao-status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="TODAS">Todas</SelectItem>
              <SelectItem value="NOVA">Novas</SelectItem>
              <SelectItem value="LIDA">Lidas</SelectItem>
              <SelectItem value="ARQUIVADA">Arquivadas</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <button type="submit" className={actionClass}>
          Filtrar
        </button>
      </form>
      {data.items.length === 0 ? (
        <p className="rounded-2xl border border-border bg-surface p-8 text-center text-sm text-muted">
          Nenhuma notificação encontrada.
        </p>
      ) : (
        <ul
          aria-label="Seus avisos"
          className="divide-y divide-border rounded-2xl border border-border bg-surface"
        >
          {data.items.map((item) => (
            <li
              key={item.id}
              className="flex min-w-0 flex-col gap-3 p-4 sm:flex-row sm:items-start sm:gap-5 sm:p-5"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                  <h2
                    className={
                      item.status === "NOVA"
                        ? "wrap-anywhere text-base font-bold"
                        : "wrap-anywhere text-base font-semibold"
                    }
                  >
                    {item.titulo}
                  </h2>
                  <span
                    className={`rounded-full px-2 py-1 text-xs font-semibold ${item.criticidade === "ALTA" ? "bg-accent-soft text-accent-foreground" : "bg-surface-muted text-secondary"}`}
                  >
                    Criticidade{" "}
                    {item.criticidade === "ALTA" ? "alta" : "normal"}
                  </span>
                  <p className="text-xs text-muted">
                    <time dateTime={item.createdAt}>
                      {formatDate(item.createdAt)}
                    </time>{" "}
                    · {labels[item.status]}
                  </p>
                </div>
                <p className="mt-2 whitespace-pre-wrap wrap-anywhere text-sm text-secondary">
                  {item.conteudo}
                </p>
                {item.lidaEm && (
                  <p className="mt-2 text-xs text-muted">
                    Lida em {formatDate(item.lidaEm)}
                    {item.arquivadaEm
                      ? ` · Arquivada em ${formatDate(item.arquivadaEm)}`
                      : ""}
                  </p>
                )}
              </div>
              {item.status !== "ARQUIVADA" ? (
                <div className="shrink-0">
                  <button
                    type="button"
                    className={actionClass}
                    disabled={mutation.isPending}
                    aria-label={`${item.status === "NOVA" ? "Marcar como lida" : "Arquivar"} ${item.titulo}`}
                    onClick={() =>
                      mutation.mutate({
                        id: item.id,
                        acao: item.status === "NOVA" ? "LER" : "ARQUIVAR",
                      })
                    }
                  >
                    {item.status === "NOVA" ? (
                      <IconMailOpened aria-hidden size={17} className="mr-2" />
                    ) : (
                      <IconArchive aria-hidden size={17} className="mr-2" />
                    )}
                    {mutation.isPending &&
                    mutation.variables?.id === item.id ? (
                      <LoadingLabel>Salvando…</LoadingLabel>
                    ) : item.status === "NOVA" ? (
                      "Marcar como lida"
                    ) : (
                      "Arquivar"
                    )}
                  </button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {data.totalPages > 1 && (
        <nav
          aria-label="Paginação de notificações"
          className="flex flex-wrap items-center justify-between gap-3 text-sm"
        >
          <span>
            {data.total} notificações · Página {data.pagina} de{" "}
            {data.totalPages}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              className={actionClass}
              disabled={data.pagina <= 1}
              onClick={() => paginate(data.pagina - 1)}
            >
              Anterior
            </button>
            <button
              type="button"
              className={actionClass}
              disabled={data.pagina >= data.totalPages}
              onClick={() => paginate(data.pagina + 1)}
            >
              Próxima
            </button>
          </div>
        </nav>
      )}
    </PageContainer>
  );
}
