"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { PageContainer } from "@/core/layout/page-container";
import {
  QueryPageError,
  QueryPageLoading,
} from "@/core/query/query-page-state";
import { Combobox } from "@/components/ui/combobox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { pendenciasQueryOptions } from "../pendencias.queries";
import { PendenciaDrawer } from "./pendencia-drawer";
import { ReconciliacaoPanel } from "../../reconciliacao/components/reconciliacao-panel";

import { actionClass, labels, formatDate } from "./pendencia-ui";

export function PendenciasPage() {
  const router = useRouter();
  const search = useSearchParams();
  const params = new URLSearchParams();
  for (const name of [
    "status",
    "prioridade",
    "modulo",
    "responsavelId",
    "pagina",
  ]) {
    const value = search.get(name);
    if (value) params.set(name, value);
  }
  const query = useQuery(pendenciasQueryOptions(params.toString()));
  const [selected, setSelected] = useState<string | null>(null);
  if (query.isPending)
    return <QueryPageLoading label="Carregando pendências" />;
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
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const next = new URLSearchParams();
    for (const key of ["status", "prioridade", "modulo", "responsavelId"]) {
      const value = String(form.get(key) ?? "");
      if (value && value !== "TODOS") next.set(key, value);
    }
    router.push(`/administracao/pendencias${next.size ? `?${next}` : ""}`);
  }
  function paginate(page: number) {
    const next = new URLSearchParams(params);
    next.set("pagina", String(page));
    router.push(`/administracao/pendencias?${next}`);
  }
  return (
    <PageContainer>
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Pendências administrativas
        </h1>
        <p className="mt-1 text-sm text-muted">
          Acompanhe ocorrências e atendimentos que precisam de atenção.
        </p>
      </header>
      {data.capabilities.reconciliar && <ReconciliacaoPanel />}
      <form
        key={JSON.stringify(data.filters)}
        onSubmit={submit}
        action="/administracao/pendencias"
        method="get"
        className="mt-6 grid items-end gap-4 rounded-2xl border border-border bg-surface p-4 md:grid-cols-2 xl:grid-cols-5"
      >
        <Filter
          name="status"
          label="Status"
          value={data.filters.status}
          options={["ABERTA", "EM_ANALISE", "RESOLVIDA", "CANCELADA"]}
        />
        <Filter
          name="prioridade"
          label="Prioridade"
          value={data.filters.prioridade}
          options={["BAIXA", "MEDIA", "ALTA", "CRITICA"]}
        />
        <Filter
          name="modulo"
          label="Módulo"
          value={data.filters.modulo}
          options={data.references.modulos}
        />
        <div>
          <p className="mb-1 text-sm font-medium">Responsável</p>
          <Combobox
            name="responsavelId"
            ariaLabel="Filtrar por responsável"
            placeholder="Todos os responsáveis"
            defaultValue={data.filters.responsavelId ?? ""}
            options={[
              { value: "", label: "Todos os responsáveis" },
              { value: "SEM_RESPONSAVEL", label: "Sem responsável" },
              ...data.references.responsaveis.map((item) => ({
                value: item.id,
                label: item.nome,
              })),
            ]}
          />
        </div>
        <div className="flex gap-2">
          <button type="submit" className={actionClass}>
            Filtrar
          </button>
          <button
            type="button"
            onClick={() => router.push("/administracao/pendencias")}
            className={actionClass}
          >
            Limpar
          </button>
        </div>
      </form>
      <div className="mt-6 overflow-x-auto rounded-2xl border border-border bg-surface">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">
            Lista de pendências administrativas
          </caption>
          <thead className="border-b border-border bg-surface-muted text-muted">
            <tr>
              {[
                "Pendência",
                "Status",
                "Prioridade",
                "Responsável",
                "Ocorrências",
                "Ações",
              ].map((heading) => (
                <th key={heading} scope="col" className="px-4 py-3 font-medium">
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {data.items.map((item) => (
              <tr key={item.id}>
                <td className="min-w-56 max-w-md px-4 py-4">
                  <p className="line-clamp-2 font-medium text-foreground">
                    {item.descricao}
                  </p>
                  <p className="mt-1 text-xs text-muted">
                    {item.modulo} · {item.tipo}
                  </p>
                </td>
                <td className="whitespace-nowrap px-4 py-4">
                  {labels[item.status]}
                </td>
                <td className="px-4 py-4">{labels[item.prioridade]}</td>
                <td className="px-4 py-4">
                  {item.responsavelId
                    ? (data.references.responsaveis.find(
                        (user) => user.id === item.responsavelId,
                      )?.nome ?? "Responsável indisponível")
                    : "Sem responsável"}
                </td>
                <td className="px-4 py-4 tabular-nums">
                  {item.contadorRecorrencia}
                  <p className="whitespace-nowrap text-xs text-muted">
                    {formatDate(item.ultimaOcorrenciaEm)}
                  </p>
                </td>
                <td className="px-4 py-4">
                  <button
                    type="button"
                    onClick={() => setSelected(item.id)}
                    className={actionClass}
                  >
                    Detalhes
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {data.items.length === 0 ? (
          <p className="p-8 text-center text-sm text-muted">
            Nenhuma pendência encontrada. Ajuste os filtros para consultar
            outros atendimentos.
          </p>
        ) : null}
      </div>
      <nav
        aria-label="Paginação de pendências"
        className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm"
      >
        <span>
          {data.total} pendência(s) · Página {data.pagina} de {data.totalPages}
        </span>
        <div className="flex gap-2">
          <button
            className={actionClass}
            disabled={data.pagina <= 1}
            onClick={() => paginate(data.pagina - 1)}
          >
            Anterior
          </button>
          <button
            className={actionClass}
            disabled={data.pagina >= data.totalPages}
            onClick={() => paginate(data.pagina + 1)}
          >
            Próxima
          </button>
        </div>
      </nav>
      <PendenciaDrawer
        id={selected}
        onSelect={setSelected}
        canResolve={data.capabilities.resolver}
      />
    </PageContainer>
  );
}
function Filter({
  name,
  label,
  value,
  options,
}: {
  name: string;
  label: string;
  value?: string;
  options: string[];
}) {
  return (
    <div>
      <label
        htmlFor={`pendencia-${name}`}
        className="mb-1 block text-sm font-medium"
      >
        {label}
      </label>
      <Select name={name} defaultValue={value ?? "TODOS"}>
        <SelectTrigger id={`pendencia-${name}`}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="TODOS">Todos</SelectItem>
          {options.map((option) => (
            <SelectItem key={option} value={option}>
              {labels[option] ?? option}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
