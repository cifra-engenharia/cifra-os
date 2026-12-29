"use client";
import { contratoLabel } from "../contratos.presentation";

import { IconBriefcase, IconEye } from "@tabler/icons-react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";

import { ListFilters, useCompactFilters } from "@/components/ui/list-filters";
import { PageContainer } from "@/core/layout/page-container";
import { ContratoStatusActions } from "./contrato-status-actions";
import { ContratosExportButton } from "./contratos-export-button";

import type {
  ContratoListItem,
  ContratosQueryData,
} from "../contratos.queries";
import type { ContratoListInput } from "../contratos.schemas";

const VALUE_RESTRICTION_MESSAGE =
  "Você não possui permissão para visualizar valores contratuais.";

export function ContratosPageContent({
  items,
  total,
  pagina,
  totalPages,
  filters,
  references,
  canViewValues,
  canCreate,
  canInactivate = false,
  canReactivate = false,
}: ContratosQueryData) {
  const router = useRouter();
  const compact = useCompactFilters();
  const hasFilters = hasActiveFilters(filters);

  const submitFilters = (params: URLSearchParams) => {
    const query = params.toString();
    router.push(`/licitacoes/contratos${query ? `?${query}` : ""}`);
  };

  return (
    <PageContainer>
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Breadcrumb>
            <BreadcrumbList>
              <BreadcrumbItem>
                <span>Licitações</span>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbPage>Contratos</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-foreground">
            Contratos
          </h1>
          <p className="mt-1 text-sm text-muted">
            Consulte contratos, responsáveis e vigência.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 empty:hidden">
          {canViewValues && !compact ? (
            <ContratosExportButton filters={filters} />
          ) : null}
          {canCreate ? (
            <Link
              href="/licitacoes/contratos/novo"
              className="inline-flex h-10 items-center rounded-xl bg-accent px-4 text-sm font-bold text-accent-contrast hover:bg-accent-hover"
            >
              Novo contrato
            </Link>
          ) : null}
        </div>
      </header>

      <ListFilters
        search={filters.busca}
        label="Buscar contratos"
        placeholder={
          compact
            ? "Buscar contratos"
            : "Buscar por código, nome fantasia ou contrato..."
        }
        fields={[
          {
            name: "status",
            label: "Status do registro",
            value: filters.status,
            options: [
              { value: "TODOS", label: "Todos os status" },
              { value: "ATIVO", label: "Ativos" },
              { value: "INATIVO", label: "Inativos" },
            ],
          },
          {
            name: "situacao",
            label: "Situação",
            value: filters.situacao,
            options: [
              { value: "TODAS", label: "Todas as situações" },
              { value: "ATIVO", label: "Ativo" },
              { value: "SUSPENSO", label: "Suspenso" },
              { value: "ENCERRADO", label: "Encerrado" },
              { value: "RESCINDIDO", label: "Rescindido" },
            ],
          },
          {
            name: "clienteId",
            label: "Cliente",
            value: filters.clienteId ?? "TODOS",
            searchPlaceholder: "Buscar cliente...",
            options: [
              { value: "TODOS", label: "Todos os clientes" },
              ...references.clientes.map((cliente) => ({
                value: cliente.id,
                label: cliente.nome,
              })),
            ],
          },
          {
            name: "gestorId",
            label: "Gestor",
            value: filters.gestorId ?? "TODOS",
            searchPlaceholder: "Buscar gestor...",
            options: [
              { value: "TODOS", label: "Todos os gestores" },
              ...references.gestores.map((gestor) => ({
                value: gestor.id,
                label: gestor.nome,
              })),
            ],
          },
          {
            name: "estadoId",
            label: "Estado",
            value: filters.estadoId ?? "",
            additional: true,
            searchPlaceholder: "Buscar por nome do Estado...",
            emptyMessage: "Nenhum Estado encontrado.",
            options: [
              { value: "", label: "Todos os estados" },
              ...references.estados.map((estado) => ({
                value: estado.id,
                label: estado.nome,
                keywords: [estado.uf],
              })),
            ],
          },
          {
            name: "diretorId",
            label: "Diretor",
            value: filters.diretorId ?? "TODOS",
            additional: true,
            searchPlaceholder: "Buscar diretor...",
            options: [
              { value: "TODOS", label: "Todos os diretores" },
              ...references.diretores.map((diretor) => ({
                value: diretor.id,
                label: diretor.nome,
              })),
            ],
          },
          {
            name: "statusVigencia",
            label: "Status de vigência",
            value: filters.statusVigencia,
            additional: true,
            options: [
              { value: "TODOS", label: "Todos os status de vigência" },
              { value: "NAO_INICIADO", label: "Não iniciado" },
              { value: "REGULAR", label: "Regular" },
              { value: "A_VENCER", label: "A vencer" },
              { value: "VENCIDO", label: "Vencido" },
            ],
          },
          {
            name: "semaforo",
            label: "Semáforo",
            value: filters.semaforo,
            additional: true,
            options: [
              { value: "TODOS", label: "Todos os semáforos" },
              { value: "VERDE", label: "Verde" },
              { value: "AMARELO", label: "Amarelo" },
              { value: "VERMELHO", label: "Vermelho" },
            ],
          },
        ]}
        onApply={submitFilters}
      />

      <section className="overflow-hidden rounded-2xl border border-border bg-surface">
        <div className="flex items-center gap-2 border-b border-border px-3 py-3 sm:px-5">
          <span className="hidden size-9 place-items-center sm:grid rounded-lg bg-accent-soft text-accent-foreground">
            <IconBriefcase aria-hidden="true" size={19} />
          </span>
          <p className="text-sm font-semibold text-foreground">
            {total}{" "}
            {total === 1 ? "contrato encontrado" : "contratos encontrados"}
          </p>
          {canViewValues && compact && (
            <div className="ml-auto shrink-0">
              <ContratosExportButton filters={filters} />
            </div>
          )}
        </div>

        {items.length === 0 ? (
          <EmptyState filtered={hasFilters} />
        ) : (
          <>
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full min-w-[1320px] text-left text-sm">
                <thead className="bg-surface-muted text-xs text-muted">
                  <tr>
                    {[
                      "Código",
                      "Nome fantasia",
                      "Objeto",
                      "Cliente",
                      "Estado",
                      "Gestor",
                      "Situação",
                      "Vigência",
                      "Valor contratual",
                      "Ações",
                    ].map((column) => (
                      <th
                        key={column}
                        className="whitespace-nowrap px-4 py-3 font-semibold"
                      >
                        {column}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {items.map((contrato) => (
                    <ContratoRow
                      key={contrato.id}
                      contrato={contrato}
                      canViewValues={canViewValues}
                      canInactivate={canInactivate}
                      canReactivate={canReactivate}
                    />
                  ))}
                </tbody>
              </table>
            </div>
            <div className="divide-y divide-border lg:hidden">
              {items.map((contrato) => (
                <ContratoMobileCard
                  key={contrato.id}
                  contrato={contrato}
                  canViewValues={canViewValues}
                  canInactivate={canInactivate}
                  canReactivate={canReactivate}
                />
              ))}
            </div>
          </>
        )}

        {totalPages > 1 ? (
          <Pagination
            pagina={pagina}
            totalPages={totalPages}
            filters={filters}
          />
        ) : null}
      </section>
    </PageContainer>
  );
}

function ContratoRow({
  contrato,
  canViewValues,
  canInactivate,
  canReactivate,
}: {
  contrato: ContratoListItem;
  canViewValues: boolean;
  canInactivate: boolean;
  canReactivate: boolean;
}) {
  return (
    <tr className="align-top hover:bg-surface-muted/70">
      <td className="whitespace-nowrap px-4 py-4 font-mono text-xs text-secondary">
        {contrato.codigo ?? "Não informado"}
      </td>
      <td className="min-w-56 px-4 py-4">
        <Link
          href={`/licitacoes/contratos/${contrato.id}`}
          aria-label={`Visualizar ${contratoLabel(contrato)}`}
          className="font-semibold text-foreground hover:text-accent-foreground"
        >
          {contratoLabel(contrato)}
        </Link>
      </td>
      <td className="min-w-52 px-4 py-4 text-secondary">
        {contrato.contrato ?? "Não informado"}
      </td>
      <td className="min-w-44 px-4 py-4 text-secondary">
        {contrato.cliente?.nome ?? "Não informado"}
      </td>
      <td className="whitespace-nowrap px-4 py-4 text-secondary">
        <span title={contrato.estado?.nome}>
          {contrato.estado?.uf ?? "Não informado"}
        </span>
      </td>
      <td className="min-w-44 px-4 py-4 text-secondary">
        {contrato.gestor?.nome ?? "Não informado"}
      </td>
      <td className="px-4 py-4">
        <SituationBadge situacao={contrato.situacao} />
      </td>
      <td className="min-w-44 px-4 py-4 text-secondary">
        <Vigencia contrato={contrato} />
      </td>
      <td className="whitespace-nowrap px-4 py-4 font-semibold text-secondary">
        <ContractValue
          value={contrato.valorContratual}
          canViewValues={canViewValues}
        />
      </td>
      <td className="whitespace-nowrap px-4 py-4 align-top">
        <div className="flex items-start gap-1">
          <ViewLink contrato={contrato} />
          {contrato.versao !== undefined ? (
            <ContratoStatusActions
              id={contrato.id}
              codigo={contrato.codigo}
              ativo={contrato.ativo}
              versao={contrato.versao}
              canInactivate={canInactivate}
              canReactivate={canReactivate}
            />
          ) : null}
        </div>
      </td>
    </tr>
  );
}

function ContratoMobileCard({
  contrato,
  canViewValues,
  canInactivate,
  canReactivate,
}: {
  contrato: ContratoListItem;
  canViewValues: boolean;
  canInactivate: boolean;
  canReactivate: boolean;
}) {
  return (
    <article className="space-y-3 p-4 [overflow-wrap:anywhere]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <Link
            href={`/licitacoes/contratos/${contrato.id}`}
            aria-label={`Visualizar ${contratoLabel(contrato)}`}
            className="font-semibold text-foreground hover:text-accent-foreground"
          >
            {contratoLabel(contrato)}
          </Link>
          <p className="mt-1 text-sm text-muted">
            {contrato.contrato ?? "Não informado"}
          </p>
          <p className="mt-1 font-mono text-xs text-muted">
            {contrato.codigo ?? "Não informado"}
          </p>
        </div>
        <SituationBadge situacao={contrato.situacao} />
      </div>
      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        <Info
          label="Cliente"
          value={contrato.cliente?.nome ?? "Não informado"}
        />
        <Info
          label="Estado"
          value={
            contrato.estado
              ? `${contrato.estado.uf} — ${contrato.estado.nome}`
              : "Não informado"
          }
        />
        <Info label="Gestor" value={contrato.gestor?.nome ?? "Não informado"} />
        <div>
          <dt className="text-xs font-medium uppercase tracking-wide text-muted">
            Vigência
          </dt>
          <dd className="mt-1 text-secondary">
            <Vigencia contrato={contrato} />
          </dd>
        </div>
        <div>
          <dt className="text-xs font-medium uppercase tracking-wide text-muted">
            Valor contratual
          </dt>
          <dd className="mt-1 font-semibold text-secondary">
            <ContractValue
              value={contrato.valorContratual}
              canViewValues={canViewValues}
            />
          </dd>
        </div>
      </dl>
      <div className="flex justify-end">
        <div className="flex items-start gap-1">
          <ViewLink contrato={contrato} />
          {contrato.versao !== undefined ? (
            <ContratoStatusActions
              id={contrato.id}
              codigo={contrato.codigo}
              ativo={contrato.ativo}
              versao={contrato.versao}
              canInactivate={canInactivate}
              canReactivate={canReactivate}
            />
          ) : null}
        </div>
      </div>
    </article>
  );
}

function ViewLink({ contrato }: { contrato: ContratoListItem }) {
  return (
    <Link
      href={`/licitacoes/contratos/${contrato.id}`}
      aria-label={`Visualizar ${contratoLabel(contrato)}`}
      className="inline-flex items-center gap-1.5 rounded-lg px-2 py-0.5 text-xs font-semibold text-secondary hover:bg-surface-strong"
    >
      <IconEye aria-hidden="true" size={16} />
      Visualizar
    </Link>
  );
}

function ContractValue({
  value,
  canViewValues,
}: {
  value: string | null;
  canViewValues: boolean;
}) {
  if (!canViewValues) {
    return (
      <span
        title={VALUE_RESTRICTION_MESSAGE}
        aria-label={`Valor contratual oculto. ${VALUE_RESTRICTION_MESSAGE}`}
        tabIndex={0}
      >
        R$ ••••••••
      </span>
    );
  }

  return <>{value === null ? "Não informado" : formatCurrency(value)}</>;
}

function Vigencia({ contrato }: { contrato: ContratoListItem }) {
  if (!contrato.dtInicioVigCont || !contrato.dtEncVigCont)
    return <span className="text-sm text-muted">Vigência não informada</span>;
  if (!contrato.vigencia) {
    return (
      <div className="min-w-52">
        <span className="text-sm font-medium text-muted">
          Classificação indisponível
        </span>
      </div>
    );
  }

  const { statusVigencia, semaforo } = contrato.vigencia;
  const status = VIGENCIA_STATUS[statusVigencia];

  return (
    <div className="min-w-52 space-y-1.5">
      <div className="flex items-center gap-2">
        {semaforo ? (
          <span
            aria-label={`Semáforo ${SEMAFORO[semaforo].label.toLowerCase()}`}
            className={`size-2.5 shrink-0 rounded-full ${SEMAFORO[semaforo].dot}`}
          />
        ) : null}
        <span
          className={`inline-flex shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${status.style}`}
        >
          {status.label}
        </span>
      </div>
    </div>
  );
}

const VIGENCIA_STATUS = {
  NAO_INICIADO: {
    label: "Não iniciado",
    style: "bg-surface-strong text-secondary",
  },
  REGULAR: {
    label: "Regular",
    style: "bg-success-soft text-success-foreground",
  },
  A_VENCER: {
    label: "A vencer",
    style: "bg-accent-soft text-accent-foreground",
  },
  VENCIDO: { label: "Vencido", style: "bg-surface-strong text-secondary" },
} as const;

const SEMAFORO = {
  VERDE: { label: "Verde", dot: "bg-success" },
  AMARELO: { label: "Amarelo", dot: "bg-accent" },
  VERMELHO: { label: "Vermelho", dot: "bg-danger" },
} as const;

function SituationBadge({ situacao }: Pick<ContratoListItem, "situacao">) {
  const styles = {
    ATIVO: "bg-success-soft text-success-foreground",
    SUSPENSO: "bg-accent-soft text-accent-foreground",
    ENCERRADO: "bg-surface-strong text-secondary",
    RESCINDIDO: "bg-danger-soft text-danger-foreground",
  } as const;
  const labels = {
    ATIVO: "Ativo",
    SUSPENSO: "Suspenso",
    ENCERRADO: "Encerrado",
    RESCINDIDO: "Rescindido",
  } as const;

  return (
    <span
      className={`inline-flex shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${styles[situacao]}`}
    >
      {labels[situacao]}
    </span>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-muted">
        {label}
      </dt>
      <dd className="mt-1 text-secondary">{value}</dd>
    </div>
  );
}

function EmptyState({ filtered }: { filtered: boolean }) {
  return (
    <div className="grid min-h-64 place-items-center px-6 text-center">
      <div>
        <IconBriefcase
          aria-hidden="true"
          size={30}
          className="mx-auto text-disabled"
        />
        <h2 className="mt-3 font-semibold text-foreground">
          {filtered
            ? "Nenhum contrato corresponde aos filtros"
            : "Nenhum contrato cadastrado"}
        </h2>
        <p className="mt-1 text-sm text-muted">
          {filtered
            ? "Ajuste a busca ou os filtros para consultar outros contratos."
            : "Os contratos cadastrados serão apresentados aqui."}
        </p>
      </div>
    </div>
  );
}

function Pagination({
  pagina,
  totalPages,
  filters,
}: {
  pagina: number;
  totalPages: number;
  filters: ContratoListInput;
}) {
  const href = (nextPage: number) => {
    const params = new URLSearchParams();
    if (filters.busca) params.set("busca", filters.busca);
    if (filters.status !== "TODOS") params.set("status", filters.status);
    if (filters.situacao !== "TODAS") params.set("situacao", filters.situacao);
    if (filters.estadoId) params.set("estadoId", filters.estadoId);
    if (filters.clienteId) params.set("clienteId", filters.clienteId);
    if (filters.gestorId) params.set("gestorId", filters.gestorId);
    if (filters.diretorId) params.set("diretorId", filters.diretorId);
    if (filters.statusVigencia !== "TODOS")
      params.set("statusVigencia", filters.statusVigencia);
    if (filters.semaforo !== "TODOS") params.set("semaforo", filters.semaforo);
    params.set("pagina", String(nextPage));
    return `/licitacoes/contratos?${params}`;
  };

  return (
    <div className="flex items-center justify-between border-t border-border px-5 py-4 text-sm">
      <span className="text-muted">
        Página {pagina} de {totalPages}
      </span>
      <div className="flex gap-2">
        {pagina > 1 ? (
          <Link
            href={href(pagina - 1)}
            className="rounded-lg border border-border px-3 py-2 font-semibold text-secondary hover:bg-surface-muted"
          >
            Anterior
          </Link>
        ) : null}
        {pagina < totalPages ? (
          <Link
            href={href(pagina + 1)}
            className="rounded-lg border border-border px-3 py-2 font-semibold text-secondary hover:bg-surface-muted"
          >
            Próxima
          </Link>
        ) : null}
      </div>
    </div>
  );
}

function hasActiveFilters(filters: ContratoListInput) {
  return Boolean(
    filters.busca ||
    filters.status !== "TODOS" ||
    filters.situacao !== "TODAS" ||
    filters.estadoId ||
    filters.clienteId ||
    filters.gestorId ||
    filters.diretorId ||
    filters.statusVigencia !== "TODOS" ||
    filters.semaforo !== "TODOS",
  );
}

function formatCurrency(value: string) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  })
    .format(Number(value))
    .replaceAll("\u00a0", " ");
}
