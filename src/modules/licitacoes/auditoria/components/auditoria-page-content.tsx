"use client";
import { contratoLabel } from "../../contratos/contratos.presentation";

import { useState } from "react";
import {
  IconChevronDown,
  IconChevronUp,
  IconEye,
  IconFileSearch,
  IconLock,
  IconX,
} from "@tabler/icons-react";
import { useRouter } from "next/navigation";

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Combobox } from "@/components/ui/combobox";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PageContainer } from "@/core/layout/page-container";

import { AUDIT_FINANCIAL_REDACTION } from "../auditoria.redaction";
import type {
  AuditoriaEvent,
  AuditoriaQueryData,
  AuditJsonValue,
} from "../auditoria.queries";

export function AuditoriaPageContent(data: AuditoriaQueryData) {
  const router = useRouter();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = data.items.find(({ id }) => id === selectedId) ?? null;
  const hasFilters = Object.entries(data.filters).some(
    ([key, value]) => key !== "pagina" && Boolean(value),
  );

  const submitFilters = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const params = new URLSearchParams();
    appendDateTime(params, "inicio", form.get("inicio"));
    appendDateTime(params, "fim", form.get("fim"));
    appendFilter(params, "usuarioId", form.get("usuarioId"));
    appendFilter(params, "entidade", form.get("entidade"));
    appendFilter(params, "acao", form.get("acao"));
    appendFilter(params, "contratoId", form.get("contratoId"));
    const query = params.toString();
    router.push(`/licitacoes/auditoria${query ? `?${query}` : ""}`);
  };

  return (
    <PageContainer>
      <header>
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <span>Licitações</span>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>Auditoria</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-foreground">
          Auditoria
        </h1>
        <p className="mt-1 text-sm text-muted">
          Consulte eventos registrados pelas operações de Licitações.
        </p>
      </header>

      {!data.canViewFinancial ? (
        <div className="flex items-start gap-3 rounded-xl border border-border bg-surface-muted px-4 py-3 text-sm text-secondary">
          <IconLock aria-hidden="true" className="mt-0.5 shrink-0" size={18} />
          <p>
            Os valores financeiros estão protegidos. Os demais dados permanecem
            disponíveis para investigação.
          </p>
        </div>
      ) : null}

      <AuditFilters
        data={data}
        onSubmit={submitFilters}
        onClear={() => router.push("/licitacoes/auditoria")}
      />

      <section className="overflow-hidden rounded-2xl border border-border bg-surface">
        <div className="flex items-center gap-3 border-b border-border px-5 py-4">
          <span className="grid size-9 place-items-center rounded-lg bg-accent-soft text-accent-foreground">
            <IconFileSearch aria-hidden="true" size={19} />
          </span>
          <p className="text-sm font-semibold text-foreground">
            {data.total}{" "}
            {data.total === 1 ? "evento encontrado" : "eventos encontrados"}
          </p>
        </div>

        {data.items.length === 0 ? (
          <div className="grid min-h-64 place-items-center px-6 text-center">
            <div>
              <IconFileSearch
                aria-hidden="true"
                size={30}
                className="mx-auto text-disabled"
              />
              <h2 className="mt-3 font-semibold text-foreground">
                {hasFilters
                  ? "Nenhum evento corresponde aos filtros"
                  : "Nenhum evento de auditoria registrado"}
              </h2>
              <p className="mt-1 text-sm text-muted">
                {hasFilters
                  ? "Ajuste o período ou os filtros selecionados."
                  : "Os eventos aparecerão aqui conforme as operações forem realizadas."}
              </p>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="bg-surface-muted text-xs uppercase tracking-wide text-muted">
                <tr>
                  <th className="px-5 py-3 font-semibold">Data</th>
                  <th className="px-5 py-3 font-semibold">Usuário</th>
                  <th className="px-5 py-3 font-semibold">Entidade</th>
                  <th className="px-5 py-3 font-semibold">Operação</th>
                  <th className="px-5 py-3 font-semibold">Versão</th>
                  <th className="px-5 py-3 text-right font-semibold">
                    Detalhes
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.items.map((event) => (
                  <tr key={event.id} className="text-secondary">
                    <td className="whitespace-nowrap px-5 py-4">
                      {formatDateTime(event.createdAt)}
                    </td>
                    <td className="px-5 py-4">
                      <span className="block font-medium text-foreground">
                        {event.usuario?.nome ?? "Sistema"}
                        {event.usuarioIncorporadoEmail ? (
                          <span className="block break-all text-xs">
                            Incorporando {event.usuarioIncorporadoEmail}
                          </span>
                        ) : null}
                      </span>
                      {event.usuario ? (
                        <span className="text-xs text-muted">
                          {event.usuario.email}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-5 py-4">
                      <span className="font-medium text-foreground">
                        {humanize(event.entidade)}
                      </span>
                      <span className="block max-w-48 truncate font-mono text-xs text-muted">
                        {event.entidadeId}
                      </span>
                    </td>
                    <td className="px-5 py-4">{humanize(event.acao)}</td>
                    <td className="px-5 py-4">{event.versaoEntidade ?? "—"}</td>
                    <td className="px-5 py-4 text-right">
                      <button
                        type="button"
                        aria-label={
                          selectedId === event.id
                            ? "Ocultar detalhes"
                            : "Ver detalhes"
                        }
                        onClick={() =>
                          setSelectedId(
                            selectedId === event.id ? null : event.id,
                          )
                        }
                        className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-border px-3 text-xs font-semibold text-secondary hover:bg-surface-muted"
                      >
                        <IconEye aria-hidden="true" size={16} />
                        {selectedId === event.id ? "Ocultar" : "Ver detalhes"}
                        {selectedId === event.id ? (
                          <IconChevronUp aria-hidden="true" size={15} />
                        ) : (
                          <IconChevronDown aria-hidden="true" size={15} />
                        )}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {data.totalPages > 1 ? <Pagination data={data} /> : null}
      </section>
      {selected ? (
        <AuditDetailsDialog
          event={selected}
          onOpenChange={(open) => {
            if (!open) setSelectedId(null);
          }}
        />
      ) : null}
    </PageContainer>
  );
}

function AuditFilters({
  data,
  onSubmit,
  onClear,
}: {
  data: AuditoriaQueryData;
  onSubmit(event: React.FormEvent<HTMLFormElement>): void;
  onClear(): void;
}) {
  return (
    <form
      onSubmit={onSubmit}
      className="grid gap-4 rounded-2xl border border-border bg-surface p-4 sm:grid-cols-2 xl:grid-cols-3"
    >
      <DateTimeField name="inicio" label="Início" value={data.filters.inicio} />
      <DateTimeField name="fim" label="Fim" value={data.filters.fim} />
      <SelectFilter
        name="usuarioId"
        label="Usuário"
        value={data.filters.usuarioId}
        options={data.references.usuarios.map(({ id, nome }) => ({
          value: id,
          label: nome,
        }))}
      />
      <SelectFilter
        name="entidade"
        label="Entidade"
        value={data.filters.entidade}
        options={data.references.entidades.map((value) => ({
          value,
          label: humanize(value),
        }))}
      />
      <SelectFilter
        name="acao"
        label="Operação"
        value={data.filters.acao}
        options={data.references.acoes.map((value) => ({
          value,
          label: humanize(value),
        }))}
      />
      <div className="grid gap-2 text-sm font-semibold text-secondary">
        <span>Contrato</span>
        <Combobox
          name="contratoId"
          ariaLabel="Contrato"
          defaultValue={data.filters.contratoId ?? ""}
          placeholder="Todos os contratos"
          searchPlaceholder="Buscar contrato..."
          emptyMessage="Nenhum contrato encontrado."
          options={data.references.contratos.map(
            ({ id, codigo, nomeFantasia }) => ({
              value: id,
              label: contratoLabel({ id, nomeFantasia, codigo }),
              keywords: [codigo ?? "", nomeFantasia ?? ""],
            }),
          )}
        />
      </div>
      <div className="flex justify-end gap-3 sm:col-span-2 xl:col-span-3">
        <button
          type="button"
          onClick={onClear}
          className="h-10 cursor-pointer px-4 text-sm font-semibold text-secondary hover:text-foreground"
        >
          Limpar
        </button>
        <button className="h-10 cursor-pointer rounded-xl bg-accent px-5 text-sm font-bold text-accent-contrast hover:bg-accent-hover">
          Aplicar filtros
        </button>
      </div>
    </form>
  );
}

function DateTimeField({
  name,
  label,
  value,
}: {
  name: string;
  label: string;
  value: string | null;
}) {
  return (
    <label className="grid gap-2 text-sm font-semibold text-secondary">
      {label}
      <input
        type="datetime-local"
        name={name}
        defaultValue={toLocalDateTime(value)}
        className="h-11 rounded-xl border border-border-strong bg-surface px-3 font-normal outline-none focus:border-focus focus:ring-4 focus:ring-focus/25"
      />
    </label>
  );
}

function SelectFilter({
  name,
  label,
  value,
  options,
}: {
  name: string;
  label: string;
  value: string | null;
  options: Array<{ value: string; label: string }>;
}) {
  return (
    <div className="grid gap-2 text-sm font-semibold text-secondary">
      <span>{label}</span>
      <Select name={name} defaultValue={value ?? "TODOS"}>
        <SelectTrigger aria-label={label}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="TODOS">Todos</SelectItem>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function AuditDetailsDialog({
  event,
  onOpenChange,
}: {
  event: AuditoriaEvent;
  onOpenChange(open: boolean): void;
}) {
  const previous = asRecord(event.dadosAnteriores);
  const next = asRecord(event.dadosNovos);
  const changedFields = Array.isArray(event.camposAlterados)
    ? event.camposAlterados.filter(
        (field): field is string => typeof field === "string",
      )
    : [];
  const fields =
    changedFields.length > 0
      ? changedFields
      : [
          ...new Set([
            ...Object.keys(previous ?? {}),
            ...Object.keys(next ?? {}),
          ]),
        ];

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl">
        <DialogHeader>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent-foreground">
              Licitações
            </p>
            <DialogTitle className="mt-1">Detalhes do evento</DialogTitle>
            <DialogDescription className="mt-1">
              Compare os dados registrados antes e depois da operação.
            </DialogDescription>
          </div>
          <DialogClose
            aria-label="Fechar"
            className="grid size-9 cursor-pointer place-items-center rounded-lg text-muted hover:bg-surface-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            <IconX aria-hidden="true" size={20} />
          </DialogClose>
        </DialogHeader>
        <div className="min-h-0 overflow-y-auto bg-surface-muted px-5 py-5 sm:px-7">
          <dl className="grid gap-3 text-sm sm:grid-cols-3">
            <DetailMeta label="ID da entidade" value={event.entidadeId} />
            <DetailMeta
              label="Request ID"
              value={event.requestId ?? "Não informado"}
            />
            <DetailMeta
              label="Versão"
              value={String(event.versaoEntidade ?? "Não informada")}
            />
          </dl>
          {previous || next ? (
            <div className="mt-5 overflow-x-auto rounded-xl border border-border bg-surface">
              <table className="w-full min-w-[620px] text-left text-sm">
                <thead className="bg-surface-muted text-xs uppercase tracking-wide text-muted">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Campo</th>
                    <th className="px-4 py-3 font-semibold">Antes</th>
                    <th className="px-4 py-3 font-semibold">Depois</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {fields.map((field) => (
                    <tr key={field}>
                      <th className="px-4 py-3 font-medium text-foreground">
                        {humanize(field)}
                      </th>
                      <td className="px-4 py-3 text-secondary">
                        <AuditValue value={previous?.[field]} />
                      </td>
                      <td className="px-4 py-3 text-secondary">
                        <AuditValue value={next?.[field]} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="mt-4 text-sm text-muted">
              Este evento não possui snapshot anterior ou posterior.
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function AuditValue({ value }: { value: AuditJsonValue | undefined }) {
  if (value === AUDIT_FINANCIAL_REDACTION)
    return <span className="font-semibold text-muted">Protegido</span>;
  if (value === undefined || value === null)
    return <span className="text-muted">—</span>;
  if (typeof value === "object")
    return <code className="break-all text-xs">{JSON.stringify(value)}</code>;
  if (typeof value === "boolean") return <>{value ? "Sim" : "Não"}</>;
  return <>{String(value)}</>;
}

function DetailMeta({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-semibold uppercase tracking-wide text-muted">
        {label}
      </dt>
      <dd className="mt-1 break-all font-mono text-xs text-secondary">
        {value}
      </dd>
    </div>
  );
}

function Pagination({ data }: { data: AuditoriaQueryData }) {
  return (
    <div className="flex items-center justify-between border-t border-border px-5 py-4 text-sm">
      <span className="text-muted">
        Página {data.pagina} de {data.totalPages}
      </span>
      <div className="flex gap-2">
        <a
          href={pageHref(data, data.pagina - 1)}
          aria-disabled={data.pagina === 1}
          className="rounded-lg border border-border px-3 py-2 font-semibold text-secondary aria-disabled:pointer-events-none aria-disabled:opacity-40"
        >
          Anterior
        </a>
        <a
          href={pageHref(data, data.pagina + 1)}
          aria-disabled={data.pagina === data.totalPages}
          className="rounded-lg border border-border px-3 py-2 font-semibold text-secondary aria-disabled:pointer-events-none aria-disabled:opacity-40"
        >
          Próxima
        </a>
      </div>
    </div>
  );
}

function pageHref(data: AuditoriaQueryData, pagina: number) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(data.filters))
    if (key !== "pagina" && value) params.set(key, String(value));
  if (pagina > 1) params.set("pagina", String(pagina));
  const query = params.toString();
  return `/licitacoes/auditoria${query ? `?${query}` : ""}`;
}

function appendFilter(
  params: URLSearchParams,
  name: string,
  value: FormDataEntryValue | null,
) {
  const normalized = String(value ?? "").trim();
  if (normalized && normalized !== "TODOS") params.set(name, normalized);
}

function appendDateTime(
  params: URLSearchParams,
  name: string,
  value: FormDataEntryValue | null,
) {
  const normalized = String(value ?? "").trim();
  if (normalized) params.set(name, new Date(normalized).toISOString());
}

function toLocalDateTime(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function asRecord(
  value: AuditJsonValue,
): Record<string, AuditJsonValue> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value
    : null;
}

function humanize(value: string) {
  return value
    .replaceAll("_", " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .toLocaleLowerCase("pt-BR")
    .replace(/^./, (letter) => letter.toLocaleUpperCase("pt-BR"));
}

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(value));
}
