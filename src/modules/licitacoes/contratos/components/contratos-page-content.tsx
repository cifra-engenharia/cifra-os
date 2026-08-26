"use client";

import { useState } from "react";

import {
  IconAlertTriangle,
  IconBriefcase,
  IconChevronDown,
  IconEye,
  IconSearch,
} from "@tabler/icons-react";
import Link from "next/link";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PageContainer } from "@/core/layout/page-container";
import { VigenciaDrawer } from "@/modules/licitacoes/vigencia/components/vigencia-drawer";
import { ContratoStatusActions } from "./contrato-status-actions";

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
  vigenciaConfiguration,
  canViewValues,
  canViewVigencia,
  canCreate,
  canInactivate = false,
  canReactivate = false,
}: ContratosQueryData) {
  const router = useRouter();
  const [showMoreFilters, setShowMoreFilters] = useState(
    Boolean(
      filters.estadoId ||
      filters.diretorId ||
      filters.statusVigencia !== "TODOS" ||
      filters.semaforo !== "TODOS",
    ),
  );
  const hasFilters = hasActiveFilters(filters);
  const vigenciaAvailable = vigenciaConfiguration.status === "VALIDA";

  const submitFilters = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const params = new URLSearchParams();
    appendFilter(params, "busca", data.get("busca"));
    appendFilter(params, "status", data.get("status"), "TODOS");
    appendFilter(params, "situacao", data.get("situacao"), "TODAS");
    appendFilter(params, "estadoId", data.get("estadoId"), "TODOS");
    appendFilter(params, "clienteId", data.get("clienteId"), "TODOS");
    appendFilter(params, "gestorId", data.get("gestorId"), "TODOS");
    appendFilter(params, "diretorId", data.get("diretorId"), "TODOS");
    appendFilter(params, "statusVigencia", data.get("statusVigencia"), "TODOS");
    appendFilter(params, "semaforo", data.get("semaforo"), "TODOS");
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
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-[#19191a]">
            Contratos
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Consulte contratos, responsáveis, vigência e situação operacional.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canViewVigencia ? <VigenciaDrawer /> : null}
          {canCreate ? (
            <Link
              href="/licitacoes/contratos/novo"
              className="inline-flex h-10 items-center rounded-xl bg-amber-400 px-4 text-sm font-bold text-slate-950 hover:bg-amber-300"
            >
              Novo contrato
            </Link>
          ) : null}
        </div>
      </header>

      {!vigenciaAvailable ? (
        <VigenciaConfigurationAlert
          status={vigenciaConfiguration.status}
          problemas={vigenciaConfiguration.problemas}
        />
      ) : null}

      <form
        onSubmit={submitFilters}
        className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4"
      >
        <div className="grid gap-3 xl:grid-cols-[minmax(260px,1.5fr)_repeat(4,minmax(150px,1fr))_auto]">
          <label className="relative">
            <span className="sr-only">Buscar contratos</span>
            <IconSearch
              aria-hidden="true"
              size={18}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              name="busca"
              defaultValue={filters.busca}
              placeholder="Buscar por código, nome fantasia ou contrato..."
              maxLength={200}
              className="h-11 w-full rounded-xl border border-slate-300 pl-10 pr-3 text-sm outline-none focus:border-amber-600 focus:ring-4 focus:ring-amber-500/15"
            />
          </label>
          <FilterSelect
            name="status"
            label="Filtrar por status do registro"
            defaultValue={filters.status}
            options={[
              { value: "TODOS", label: "Todos os status" },
              { value: "ATIVO", label: "Ativos" },
              { value: "INATIVO", label: "Inativos" },
            ]}
          />
          <FilterSelect
            name="situacao"
            label="Filtrar por situação"
            defaultValue={filters.situacao}
            options={[
              { value: "TODAS", label: "Todas as situações" },
              { value: "ATIVO", label: "Ativo" },
              { value: "SUSPENSO", label: "Suspenso" },
              { value: "ENCERRADO", label: "Encerrado" },
              { value: "RESCINDIDO", label: "Rescindido" },
            ]}
          />
          <FilterSelect
            name="clienteId"
            label="Filtrar por cliente"
            defaultValue={filters.clienteId ?? "TODOS"}
            options={[
              { value: "TODOS", label: "Todos os clientes" },
              ...references.clientes.map((cliente) => ({
                value: cliente.id,
                label: cliente.nome,
              })),
            ]}
          />
          <FilterSelect
            name="gestorId"
            label="Filtrar por gestor"
            defaultValue={filters.gestorId ?? "TODOS"}
            options={[
              { value: "TODOS", label: "Todos os gestores" },
              ...references.gestores.map((gestor) => ({
                value: gestor.id,
                label: gestor.nome,
              })),
            ]}
          />
          <button
            type="submit"
            className="h-11 cursor-pointer rounded-xl border border-slate-300 px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Filtrar
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            aria-expanded={showMoreFilters}
            onClick={() => setShowMoreFilters((current) => !current)}
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl px-3 text-sm font-semibold text-slate-600 hover:bg-slate-50"
          >
            Mais filtros
            <IconChevronDown
              aria-hidden="true"
              size={17}
              className={showMoreFilters ? "rotate-180" : undefined}
            />
          </button>
          {hasFilters ? (
            <Link
              href="/licitacoes/contratos"
              className="text-sm font-semibold text-amber-800 hover:text-amber-900"
            >
              Limpar filtros
            </Link>
          ) : null}
        </div>

        {showMoreFilters ? (
          <div className="grid max-w-5xl gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Combobox
              name="estadoId"
              ariaLabel="Filtrar por estado"
              defaultValue={filters.estadoId ?? ""}
              placeholder="Todos os estados"
              searchPlaceholder="Buscar por nome do Estado..."
              emptyMessage="Nenhum Estado encontrado."
              options={[
                { value: "", label: "Todos os estados" },
                ...references.estados.map((estado) => ({
                  value: estado.id,
                  label: estado.nome,
                  keywords: [estado.uf],
                })),
              ]}
            />
            <FilterSelect
              name="diretorId"
              label="Filtrar por diretor"
              defaultValue={filters.diretorId ?? "TODOS"}
              options={[
                { value: "TODOS", label: "Todos os diretores" },
                ...references.diretores.map((diretor) => ({
                  value: diretor.id,
                  label: diretor.nome,
                })),
              ]}
            />
            <FilterSelect
              name="statusVigencia"
              label="Filtrar por status de vigência"
              defaultValue={filters.statusVigencia}
              disabled={!vigenciaAvailable}
              options={[
                { value: "TODOS", label: "Todos os status de vigência" },
                { value: "NAO_INICIADO", label: "Não iniciado" },
                { value: "REGULAR", label: "Regular" },
                { value: "A_VENCER", label: "A vencer" },
                { value: "VENCIDO", label: "Vencido" },
              ]}
            />
            <FilterSelect
              name="semaforo"
              label="Filtrar por semáforo"
              defaultValue={filters.semaforo}
              disabled={!vigenciaAvailable}
              options={[
                { value: "TODOS", label: "Todos os semáforos" },
                { value: "VERDE", label: "Verde" },
                { value: "AMARELO", label: "Amarelo" },
                { value: "LARANJA", label: "Laranja" },
                { value: "VERMELHO", label: "Vermelho" },
              ]}
            />
          </div>
        ) : null}
      </form>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-4">
          <span className="grid size-9 place-items-center rounded-lg bg-amber-50 text-amber-800">
            <IconBriefcase aria-hidden="true" size={19} />
          </span>
          <p className="text-sm font-semibold text-[#19191a]">
            {total}{" "}
            {total === 1 ? "contrato encontrado" : "contratos encontrados"}
          </p>
        </div>

        {items.length === 0 ? (
          <EmptyState filtered={hasFilters} />
        ) : (
          <>
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full min-w-[1320px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    {[
                      "Código",
                      "Nome fantasia",
                      "Contrato",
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
                <tbody className="divide-y divide-slate-100">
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
            <div className="divide-y divide-slate-100 lg:hidden">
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
    <tr className="align-top hover:bg-slate-50/70">
      <td className="whitespace-nowrap px-4 py-4 font-mono text-xs text-slate-600">
        {contrato.codigo}
      </td>
      <td className="min-w-56 px-4 py-4">
        <Link
          href={`/licitacoes/contratos/${contrato.id}`}
          aria-label={`Visualizar ${contrato.nomeFantasia}`}
          className="font-semibold text-[#19191a] hover:text-amber-800"
        >
          {contrato.nomeFantasia}
        </Link>
      </td>
      <td className="min-w-52 px-4 py-4 text-slate-600">{contrato.contrato}</td>
      <td className="min-w-44 px-4 py-4 text-slate-700">
        {contrato.cliente.nome}
      </td>
      <td className="whitespace-nowrap px-4 py-4 text-slate-700">
        <span title={contrato.estado.nome}>{contrato.estado.uf}</span>
      </td>
      <td className="min-w-44 px-4 py-4 text-slate-700">
        {contrato.gestor.nome}
      </td>
      <td className="px-4 py-4">
        <SituationBadge situacao={contrato.situacao} />
        <span className="mt-1 block text-xs text-slate-500">
          {contrato.ativo ? "Registro ativo" : "Registro inativo"}
        </span>
      </td>
      <td className="min-w-44 px-4 py-4 text-slate-700">
        <Vigencia contrato={contrato} />
      </td>
      <td className="whitespace-nowrap px-4 py-4 font-semibold text-slate-700">
        <ContractValue
          value={contrato.valorContratual}
          canViewValues={canViewValues}
        />
      </td>
      <td className="whitespace-nowrap px-4 py-4">
        <div className="flex gap-1">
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
    <article className="space-y-4 p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <Link
            href={`/licitacoes/contratos/${contrato.id}`}
            aria-label={`Visualizar ${contrato.nomeFantasia}`}
            className="font-semibold text-[#19191a] hover:text-amber-800"
          >
            {contrato.nomeFantasia}
          </Link>
          <p className="mt-1 text-sm text-slate-500">{contrato.contrato}</p>
          <p className="mt-1 font-mono text-xs text-slate-500">
            {contrato.codigo}
          </p>
        </div>
        <SituationBadge situacao={contrato.situacao} />
      </div>
      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        <Info label="Cliente" value={contrato.cliente.nome} />
        <Info
          label="Estado"
          value={`${contrato.estado.uf} — ${contrato.estado.nome}`}
        />
        <Info label="Gestor" value={contrato.gestor.nome} />
        <div>
          <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">
            Vigência
          </dt>
          <dd className="mt-1 text-slate-700">
            <Vigencia contrato={contrato} />
          </dd>
        </div>
        <div>
          <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">
            Valor contratual
          </dt>
          <dd className="mt-1 font-semibold text-slate-700">
            <ContractValue
              value={contrato.valorContratual}
              canViewValues={canViewValues}
            />
          </dd>
        </div>
        <Info
          label="Status do registro"
          value={contrato.ativo ? "Ativo" : "Inativo"}
        />
      </dl>
      <div className="flex justify-end">
        <div className="flex gap-1">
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
      aria-label={`Visualizar ${contrato.nomeFantasia}`}
      className="inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold text-slate-600 hover:bg-slate-100"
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

  return <>{value === null ? "—" : formatCurrency(value)}</>;
}

function Vigencia({ contrato }: { contrato: ContratoListItem }) {
  if (!contrato.vigencia) {
    return (
      <div className="min-w-52">
        <span className="text-sm font-medium text-slate-500">
          Classificação indisponível
        </span>
        <VigenciaPeriod contrato={contrato} />
      </div>
    );
  }

  const { statusVigencia, semaforo, diasRestantesVigencia } = contrato.vigencia;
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
          className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${status.style}`}
        >
          {status.label}
        </span>
      </div>
      <p className="whitespace-nowrap text-xs font-medium text-slate-600">
        {formatRemainingDays(diasRestantesVigencia, statusVigencia)}
      </p>
      <VigenciaPeriod contrato={contrato} />
    </div>
  );
}

const VIGENCIA_STATUS = {
  NAO_INICIADO: {
    label: "Não iniciado",
    style: "bg-slate-100 text-slate-700",
  },
  REGULAR: { label: "Regular", style: "bg-emerald-50 text-emerald-800" },
  A_VENCER: { label: "A vencer", style: "bg-amber-100 text-amber-900" },
  VENCIDO: { label: "Vencido", style: "bg-slate-100 text-slate-700" },
} as const;

const SEMAFORO = {
  VERDE: { label: "Verde", dot: "bg-emerald-500" },
  AMARELO: { label: "Amarelo", dot: "bg-amber-400" },
  LARANJA: { label: "Laranja", dot: "bg-orange-500" },
  VERMELHO: { label: "Vermelho", dot: "bg-red-500" },
} as const;

function VigenciaPeriod({ contrato }: { contrato: ContratoListItem }) {
  return (
    <p className="whitespace-nowrap text-xs text-slate-400">
      {formatDate(contrato.dtInicioCont)} → {formatDate(contrato.dtEncVigCont)}
    </p>
  );
}

function formatRemainingDays(
  days: number,
  status: NonNullable<ContratoListItem["vigencia"]>["statusVigencia"],
) {
  if (status === "VENCIDO") {
    const elapsed = Math.abs(days);
    return `Vencido há ${elapsed} ${elapsed === 1 ? "dia" : "dias"}`;
  }
  if (days === 0) return "Encerra hoje";
  return `${days} ${days === 1 ? "dia restante" : "dias restantes"}`;
}

function VigenciaConfigurationAlert({
  status,
  problemas,
}: ContratosQueryData["vigenciaConfiguration"]) {
  return (
    <section
      role="alert"
      className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-950"
    >
      <IconAlertTriangle
        aria-hidden="true"
        className="mt-0.5 shrink-0"
        size={20}
      />
      <div>
        <h2 className="text-sm font-semibold">
          Classificação de vigência indisponível
        </h2>
        <p className="mt-1 text-sm text-amber-900">
          {status === "VAZIA"
            ? "Ainda não existem faixas ativas. Status, semáforo e filtros de vigência ficam indisponíveis até a configuração ser criada."
            : "As faixas atuais precisam ser corrigidas antes que status, semáforo e filtros de vigência possam ser usados."}
        </p>
        {problemas.length > 0 ? (
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-amber-900">
            {problemas.map((problema) => (
              <li key={problema}>{problema}</li>
            ))}
          </ul>
        ) : null}
      </div>
    </section>
  );
}

function SituationBadge({ situacao }: Pick<ContratoListItem, "situacao">) {
  const styles = {
    ATIVO: "bg-emerald-50 text-emerald-800",
    SUSPENSO: "bg-amber-100 text-amber-900",
    ENCERRADO: "bg-slate-100 text-slate-700",
    RESCINDIDO: "bg-red-50 text-red-800",
  } as const;
  const labels = {
    ATIVO: "Ativo",
    SUSPENSO: "Suspenso",
    ENCERRADO: "Encerrado",
    RESCINDIDO: "Rescindido",
  } as const;

  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${styles[situacao]}`}
    >
      {labels[situacao]}
    </span>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">
        {label}
      </dt>
      <dd className="mt-1 text-slate-700">{value}</dd>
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
          className="mx-auto text-slate-300"
        />
        <h2 className="mt-3 font-semibold text-[#19191a]">
          {filtered
            ? "Nenhum contrato corresponde aos filtros"
            : "Nenhum contrato cadastrado"}
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          {filtered
            ? "Ajuste a busca ou os filtros para consultar outros contratos."
            : "Os contratos cadastrados serão apresentados aqui."}
        </p>
      </div>
    </div>
  );
}

function FilterSelect({
  name,
  label,
  defaultValue,
  options,
  disabled = false,
}: {
  name: string;
  label: string;
  defaultValue: string;
  options: Array<{ value: string; label: string }>;
  disabled?: boolean;
}) {
  return (
    <Select name={name} defaultValue={defaultValue} disabled={disabled}>
      <SelectTrigger aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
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
    <div className="flex items-center justify-between border-t border-slate-100 px-5 py-4 text-sm">
      <span className="text-slate-500">
        Página {pagina} de {totalPages}
      </span>
      <div className="flex gap-2">
        {pagina > 1 ? (
          <Link
            href={href(pagina - 1)}
            className="rounded-lg border border-slate-200 px-3 py-2 font-semibold text-slate-600 hover:bg-slate-50"
          >
            Anterior
          </Link>
        ) : null}
        {pagina < totalPages ? (
          <Link
            href={href(pagina + 1)}
            className="rounded-lg border border-slate-200 px-3 py-2 font-semibold text-slate-600 hover:bg-slate-50"
          >
            Próxima
          </Link>
        ) : null}
      </div>
    </div>
  );
}

function appendFilter(
  params: URLSearchParams,
  name: string,
  value: FormDataEntryValue | null,
  emptyValue?: string,
) {
  const normalized = String(value ?? "").trim();
  if (normalized && normalized !== emptyValue) params.set(name, normalized);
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

function formatDate(value: string) {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC" }).format(
    new Date(value),
  );
}
