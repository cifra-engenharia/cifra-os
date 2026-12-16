"use client";

import { LoadingIndicator, LoadingLabel } from "@/components/ui/loading-indicator";
import { fetchWithAccessContext } from "@/modules/auth/incorporacao/fetch-with-access-context";

import { useRef, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Combobox } from "@/components/ui/combobox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Drawer,
  DrawerBody,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { PageContainer } from "@/core/layout/page-container";
import { requestJson } from "@/core/query/query-request";
import type { AuditoriaItem, AuditoriaList } from "../consulta.service";

const endpoint = "/api/administracao/auditoria";
const page = "/administracao/auditoria";
const date = (value: string) =>
  new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "medium",
    timeZone: "America/Sao_Paulo",
  }).format(new Date(value));
const retentionLabels = {
  INDEFINIDA: "Indefinida",
  VIGENTE: "Vigente",
  EXPIRADA: "Expirada",
};

export function ConsultaAuditoriaPage() {
  const router = useRouter();
  const params = useSearchParams();
  const queryString = params.toString();
  const [selected, setSelected] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");
  const trigger = useRef<HTMLButtonElement | null>(null);
  const query = useQuery({
    queryKey: ["admin-auditoria", queryString],
    queryFn: () => requestJson<AuditoriaList>(`${endpoint}?${queryString}`),
    retry: false,
  });
  const detail = useQuery({
    queryKey: ["admin-auditoria-detail", selected],
    queryFn: () => requestJson<AuditoriaItem>(`${endpoint}/${selected}`),
    enabled: !!selected,
    retry: false,
    gcTime: 0,
  });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = new URLSearchParams();
    new FormData(event.currentTarget).forEach((value, key) => {
      if (typeof value === "string" && value && value !== "TODAS")
        next.set(key, value);
    });
    router.push(`${page}?${next}`);
  }
  function paginate(value: number) {
    const next = new URLSearchParams(queryString);
    next.set("pagina", String(value));
    router.push(`${page}?${next}`);
  }
  async function download() {
    setExporting(true);
    setExportError("");
    try {
      const response = await fetchWithAccessContext(`${endpoint}/exportar?${queryString}`, {
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(
          body?.mensagem ?? "Não foi possível exportar a auditoria.",
        );
      }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = "auditoria-administrativa.csv";
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      setExportError(
        error instanceof Error ? error.message : "Não foi possível exportar.",
      );
    } finally {
      setExporting(false);
    }
  }
  const refs = query.data?.references;
  return (
    <PageContainer>
      <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm text-muted">Administração</p>
          <h1 className="text-2xl font-semibold">Auditoria administrativa</h1>
          <p className="mt-2 text-sm text-secondary">
            Consulte alterações e compare o histórico. Registros expirados
            continuam disponíveis.
          </p>
        </div>
        <Button
          onClick={() => void download()}
          disabled={exporting || !query.data || query.isError}
        >
          {exporting ? <LoadingLabel>Exportando…</LoadingLabel> : "Exportar CSV"}
        </Button>
      </header>
      <form
        key={queryString + Boolean(refs)}
        onSubmit={submit}
        className="mb-6 grid gap-4 rounded-2xl border border-border bg-surface p-5 sm:grid-cols-2 lg:grid-cols-3"
      >
        <div>
          <label htmlFor="audit-inicio" className="mb-1 block text-sm">
            Data inicial
          </label>
          <Input
            id="audit-inicio"
            name="inicio"
            type="date"
            defaultValue={params.get("inicio") ?? ""}
          />
        </div>
        <div>
          <label htmlFor="audit-fim" className="mb-1 block text-sm">
            Data final
          </label>
          <Input
            id="audit-fim"
            name="fim"
            type="date"
            defaultValue={params.get("fim") ?? ""}
          />
        </div>
        <div>
          <span className="mb-1 block text-sm">Executor</span>
          <Combobox
            name="usuarioId"
            ariaLabel="Executor"
            placeholder="Todos os executores"
            defaultValue={params.get("usuarioId") ?? ""}
            options={[
              { value: "", label: "Todos os executores" },
              { value: "SEM_EXECUTOR", label: "Sem executor identificado" },
              ...(refs?.executores ?? []).map((e) => ({
                value: e.id,
                label: e.nome,
              })),
            ]}
          />
        </div>
        {(
          [
            ["entidade", "Entidade", refs?.entidades],
            ["acao", "Ação", refs?.acoes],
          ] as const
        ).map(([name, label, values]) => (
          <div key={name}>
            <span className="mb-1 block text-sm">{label}</span>
            <Combobox
              name={name}
              ariaLabel={label}
              placeholder="Todas"
              defaultValue={params.get(name) ?? ""}
              options={[
                { value: "", label: "Todas" },
                ...(values ?? []).map((value) => ({ value, label: value })),
              ]}
            />
          </div>
        ))}
        <div>
          <label htmlFor="audit-criticidade" className="mb-1 block text-sm">
            Criticidade
          </label>
          <Select
            name="criticidade"
            defaultValue={params.get("criticidade") ?? "TODAS"}
          >
            <SelectTrigger id="audit-criticidade">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="TODAS">Todas</SelectItem>
              <SelectItem value="NORMAL">Normal</SelectItem>
              <SelectItem value="ALTA">Alta</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <p className="text-sm text-muted sm:col-span-2">
          Módulo: Administração · Datas no horário de Brasília.
        </p>
        <div className="flex gap-2">
          <Button type="submit">Aplicar filtros</Button>
          <Button variant="outline" onClick={() => router.push(page)}>
            Limpar
          </Button>
        </div>
      </form>
      {exportError && (
        <p role="alert" className="mb-4 text-sm">
          {exportError}
        </p>
      )}
      {query.isPending ? (
        <LoadingIndicator label="Carregando auditoria…" />
      ) : query.isError ? (
        <div role="alert">
          <p>{query.error.message}</p>
          <Button variant="outline" onClick={() => void query.refetch()}>
            Tentar novamente
          </Button>
        </div>
      ) : (
        <>
          <p className="mb-3 text-sm text-muted">
            {query.data.total} eventos encontrados
          </p>
          {query.data.items.length === 0 ? (
            <p className="rounded-xl border border-border p-8 text-center">
              Nenhum evento encontrado para estes filtros.
            </p>
          ) : (
            <div
              tabIndex={0}
              role="region"
              aria-label="Eventos administrativos"
              className="max-h-[65vh] overflow-auto rounded-xl border border-border focus-visible:outline-2 focus-visible:outline-focus"
            >
              <table className="w-full border-separate border-spacing-0 text-left text-sm">
                <caption className="sr-only">
                  Histórico administrativo — horários de Brasília
                </caption>
                <thead className="sticky top-0 z-10 bg-surface-muted">
                  <tr>
                    {[
                      "Data",
                      "Executor",
                      "Ação / entidade",
                      "Resumo",
                      "Criticidade",
                      "Retenção",
                      "Detalhes",
                    ].map((label) => (
                      <th
                        scope="col"
                        key={label}
                        className="whitespace-nowrap p-3"
                      >
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {query.data.items.map((item) => (
                    <tr key={item.id} className="bg-surface">
                      <th
                        scope="row"
                        className="sticky left-0 whitespace-nowrap border-t border-border bg-surface p-3 font-normal"
                      >
                        {date(item.createdAt)}
                      </th>
                      <td className="border-t border-border p-3">
                        {item.executor}
                        {item.incorporado ? (
                          <span className="block break-all text-xs">
                            Incorporando {item.incorporado}
                          </span>
                        ) : null}
                      </td>
                      <td className="border-t border-border p-3">
                        <span className="block">{item.acao}</span>
                        <span className="text-muted">{item.entidade}</span>
                      </td>
                      <td className="min-w-56 border-t border-border p-3">
                        {item.resumo ?? "Resumo não registrado"}
                      </td>
                      <td className="border-t border-border p-3">
                        {item.criticidade === "ALTA" ? "Alta" : "Normal"}
                      </td>
                      <td className="border-t border-border p-3">
                        {retentionLabels[item.retencao.situacao]}
                      </td>
                      <td className="border-t border-border p-3">
                        <Button
                          variant="outline"
                          aria-label={`Ver detalhes de ${item.acao} em ${date(item.createdAt)}`}
                          onClick={(event) => {
                            trigger.current = event.currentTarget;
                            setSelected(item.id);
                          }}
                        >
                          Ver detalhes
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <nav
            aria-label="Paginação da auditoria"
            className="mt-4 flex items-center justify-between gap-3"
          >
            <Button
              variant="outline"
              disabled={query.data.pagina <= 1}
              onClick={() => paginate(query.data.pagina - 1)}
            >
              Anterior
            </Button>
            <span className="text-sm">
              Página {query.data.pagina} de {query.data.totalPages}
            </span>
            <Button
              variant="outline"
              disabled={query.data.pagina >= query.data.totalPages}
              onClick={() => paginate(query.data.pagina + 1)}
            >
              Próxima
            </Button>
          </nav>
        </>
      )}
      <Drawer
        open={!!selected}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
      >
        <DrawerContent
          className="sm:max-w-2xl"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            trigger.current?.focus();
          }}
        >
          <DrawerHeader>
            <div>
              <DrawerTitle>Detalhes do evento</DrawerTitle>
              <DrawerDescription>
                Comparação dos dados registrados na auditoria.
              </DrawerDescription>
            </div>
            <DrawerClose asChild>
              <Button variant="outline">Fechar</Button>
            </DrawerClose>
          </DrawerHeader>
          <DrawerBody>
            {detail.isPending ? (
              <LoadingIndicator label="Carregando detalhe…" />
            ) : detail.isError ? (
              <div role="alert">
                <p>{detail.error.message}</p>
                <Button onClick={() => void detail.refetch()}>
                  Tentar novamente
                </Button>
              </div>
            ) : (
              detail.data && <AuditDetail item={detail.data} />
            )}
          </DrawerBody>
        </DrawerContent>
      </Drawer>
    </PageContainer>
  );
}

function AuditDetail({ item }: { item: AuditoriaItem }) {
  const asObject = (
    value: AuditoriaItem["dadosAnteriores"],
  ): Record<string, unknown> =>
    value && typeof value === "object" && !Array.isArray(value)
        ? (value as Record<string, unknown>)
      : value === "[PROTEGIDO]"
        ? { valor: value }
        : {};
  const before = asObject(item.dadosAnteriores),
    after = asObject(item.dadosNovos);
  const fields = Array.from(
    new Set([...Object.keys(before), ...Object.keys(after)]),
  );
  return (
    <div className="space-y-5">
      <p>{item.resumo ?? "Resumo não registrado"}</p>
      <p className="text-sm text-muted">
        {date(item.createdAt)} · {item.executor}
        {item.incorporado ? (
          <span className="block break-all">
            Incorporando {item.incorporado}
          </span>
        ) : null}
      </p>
      <p className="text-sm">
        Retenção: {retentionLabels[item.retencao.situacao]}
        {item.retencao.expiraEm
          ? ` · Vencimento: ${date(item.retencao.expiraEm)}`
          : ""}
      </p>
      {fields.length ? (
        <div
          role="region"
          aria-label="Comparação antes e depois"
          tabIndex={0}
          className="overflow-auto"
        >
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Comparação de campos</caption>
            <thead>
              <tr>
                {["Campo", "Antes", "Depois"].map((label) => (
                  <th key={label} scope="col" className="p-2">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {fields.map((field) => (
                <tr key={field}>
                  <th scope="row" className="border-t border-border p-2">
                    {field}
                  </th>
                  <td className="max-w-60 break-words border-t border-border p-2">
                    {JSON.stringify(before[field]) ?? "Não registrado"}
                  </td>
                  <td className="max-w-60 break-words border-t border-border p-2">
                    {JSON.stringify(after[field]) ?? "Não registrado"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p>Não há comparação registrada.</p>
      )}
      <details>
        <summary className="cursor-pointer py-3 font-semibold focus-visible:outline-2">
          Visão técnica
        </summary>
        <pre className="whitespace-pre-wrap break-all rounded-xl bg-surface-muted p-4 text-xs">
          {JSON.stringify(
            {
              id: item.id,
              entidadeId: item.entidadeId,
              usuarioId: item.usuarioId,
              correlationId: item.requestId,
              versao: item.versaoEntidade,
              camposAlterados: item.camposAlterados,
              antes: item.dadosAnteriores,
              depois: item.dadosNovos,
            },
            null,
            2,
          )}
        </pre>
      </details>
    </div>
  );
}
