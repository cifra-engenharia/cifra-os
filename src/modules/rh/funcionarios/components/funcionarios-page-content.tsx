"use client";

import { useCallback, useState } from "react";

import {
  IconArrowsExchange,
  IconEdit,
  IconEye,
  IconPlus,
  IconSearch,
  IconUserCheck,
  IconUserMinus,
  IconUsersGroup,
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
import { ImportarFuncionarios } from "./importar-funcionarios";

import {
  FuncionarioDialog,
  type FuncionarioDialogMode,
} from "./funcionario-dialog";

export type MovimentacaoPresentation = {
  executor?: string | null;
  incorporado?: string;
  encerramentoIncorporado?: string;
  encerramentoExecutor?: string | null;
  inicioEm: string;
  fimEm: string | null;
  origem: "IMPORTACAO" | "MANUAL";
  cargo: { id: string; nome: string } | null;
  contrato: { id: string; codigo: string; nome: string } | null;
};

export type VinculoPresentation = {
  id: string;
  codigo: string;
  dataAdmissao: string;
  dataDesligamento: string | null;
  setorId?: string | null;
  prazoExperienciaDias: number | null;
  fimPrazoExperiencia: string | null;
  prorrogacaoDias: number | null;
  fimProrrogacao: string | null;
  versao: number;
  movimentacoes: MovimentacaoPresentation[];
};

export type FuncionarioPresentation = {
  id: string;
  nome: string;
  cpf: string;
  logradouro: string | null;
  endereco: string | null;
  bairro: string | null;
  cidade: string | null;
  telefone: string | null;
  celular: string | null;
  cep: string;
  sexo: "MASCULINO" | "FEMININO";
  possuiDeficiencia: boolean;
  dataNascimento: string;
  idade: number;
  versao: number;
  vinculos: VinculoPresentation[];
};

export type FuncionarioReferencePresentation = {
  setores?: Array<{ id: string; nome: string; ativo: boolean }>;
  cargos: Array<{ id: string; nome: string }>;
  contratos: Array<{ id: string; codigo: string; nome: string }>;
};

export type FuncionarioCapabilities = {
  importar: boolean;
  criar: boolean;
  editar: boolean;
  desligar: boolean;
  readmitir: boolean;
};

export type FuncionariosPageData = {
  items: FuncionarioPresentation[];
  references: FuncionarioReferencePresentation;
  total: number;
  pagina: number;
  totalPages: number;
  filters: {
    busca: string;
    situacao: "TODOS" | "ATIVO" | "SEM_VINCULO_ATIVO";
    cargoId: string | null;
    contratoId: string | null;
  };
};

export function FuncionariosPageContent({
  items,
  references,
  total,
  pagina,
  totalPages,
  filters,
  capabilities,
}: FuncionariosPageData & { capabilities: FuncionarioCapabilities }) {
  const router = useRouter();
  const [dialog, setDialog] = useState<FuncionarioDialogMode | null>(null);
  const closeDialog = useCallback(() => setDialog(null), []);

  const submitFilters = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const params = new URLSearchParams();
    const busca = String(data.get("busca") ?? "").trim();
    const situacao = String(data.get("situacao") ?? "TODOS");
    const cargoId = String(data.get("cargoId") ?? "");
    const contratoId = String(data.get("contratoId") ?? "");
    if (busca) params.set("busca", busca);
    if (situacao !== "TODOS") params.set("situacao", situacao);
    if (cargoId) params.set("cargoId", cargoId);
    if (contratoId) params.set("contratoId", contratoId);
    const query = params.toString();
    router.push(`/rh-dp/funcionarios${query ? `?${query}` : ""}`);
  };

  return (
    <PageContainer>
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Breadcrumb>
            <BreadcrumbList>
              <BreadcrumbItem>
                <span>RH/DP</span>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbPage>Funcionários</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-foreground">
            Funcionários
          </h1>
          <p className="mt-1 text-sm text-muted">
            Gerencie pessoas, vínculos e o histórico de lotação.
          </p>
        </div>
        <div className="flex flex-col gap-2 lg:flex-row">
          {capabilities.importar && <ImportarFuncionarios />}
          {capabilities.criar ? (
            <button
              type="button"
              onClick={() => setDialog({ type: "NOVO" })}
              className="inline-flex h-11 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-accent px-5 text-sm font-bold text-accent-contrast hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-focus/35 active:translate-y-px"
            >
              <IconPlus aria-hidden="true" size={19} /> Novo funcionário
            </button>
          ) : null}
        </div>
      </header>

      <form
        onSubmit={submitFilters}
        className="grid gap-3 rounded-2xl border border-border bg-surface p-4 md:grid-cols-2 xl:grid-cols-[minmax(260px,1fr)_190px_220px_240px_auto]"
      >
        <label className="relative md:col-span-2 xl:col-span-1">
          <span className="sr-only">Buscar por nome, CPF ou código</span>
          <IconSearch
            aria-hidden="true"
            size={18}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-muted"
          />
          <input
            name="busca"
            defaultValue={filters.busca}
            placeholder="Nome, CPF ou código do vínculo"
            className={`${filterClass} pl-10`}
          />
        </label>
        <Select name="situacao" defaultValue={filters.situacao}>
          <SelectTrigger aria-label="Filtrar por situação">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="TODOS">Todas as situações</SelectItem>
            <SelectItem value="ATIVO">Com vínculo ativo</SelectItem>
            <SelectItem value="SEM_VINCULO_ATIVO">Sem vínculo ativo</SelectItem>
          </SelectContent>
        </Select>
        <Combobox
          key={`cargo-${filters.cargoId ?? "todos"}`}
          name="cargoId"
          ariaLabel="Filtrar por cargo"
          defaultValue={filters.cargoId ?? ""}
          placeholder="Todos os cargos"
          searchPlaceholder="Buscar cargo..."
          emptyMessage="Nenhum cargo encontrado."
          options={[
            { value: "", label: "Todos os cargos" },
            ...references.cargos.map((item) => ({
              value: item.id,
              label: item.nome,
            })),
          ]}
        />
        <Combobox
          key={`contrato-${filters.contratoId ?? "todos"}`}
          name="contratoId"
          ariaLabel="Filtrar por centro de custo"
          defaultValue={filters.contratoId ?? ""}
          placeholder="Todos os centros de custo"
          searchPlaceholder="Buscar centro de custo..."
          emptyMessage="Nenhum centro de custo encontrado."
          options={[
            { value: "", label: "Todos os centros de custo" },
            ...references.contratos.map((item) => ({
              value: item.id,
              label: `${item.nome} | ${item.codigo}`,
              keywords: [item.codigo, item.nome],
            })),
          ]}
        />
        <button className="h-11 cursor-pointer rounded-xl border border-border-strong px-5 text-sm font-semibold text-secondary hover:bg-surface-muted active:translate-y-px">
          Filtrar
        </button>
      </form>

      <section className="overflow-hidden rounded-2xl border border-border bg-surface">
        <div className="flex items-center gap-3 border-b border-border px-5 py-4">
          <span className="grid size-9 place-items-center rounded-lg bg-accent-soft text-accent-foreground">
            <IconUsersGroup aria-hidden="true" size={19} />
          </span>
          <p className="text-sm font-semibold text-foreground">
            {total}{" "}
            {total === 1
              ? "funcionário encontrado"
              : "funcionários encontrados"}
          </p>
        </div>
        {items.length === 0 ? (
          <div className="grid min-h-64 place-items-center px-6 text-center">
            <div>
              <IconUsersGroup
                aria-hidden="true"
                size={32}
                className="mx-auto text-disabled"
              />
              <h2 className="mt-3 font-semibold text-foreground">
                Nenhum funcionário encontrado
              </h2>
              <p className="mt-1 text-sm text-muted">
                Ajuste os filtros ou cadastre um novo funcionário.
              </p>
            </div>
          </div>
        ) : (
          <>
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full min-w-[1050px] text-left text-sm">
                <thead className="bg-surface-muted text-xs uppercase tracking-wide text-muted">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Funcionário</th>
                    <th className="px-5 py-3 font-semibold">Vínculo</th>
                    <th className="px-5 py-3 font-semibold">Situação</th>
                    <th className="px-5 py-3 font-semibold">Cargo atual</th>
                    <th className="px-5 py-3 font-semibold">Centro de custo</th>
                    <th className="px-5 py-3 text-right font-semibold">
                      Ações
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {items.map((employee) => (
                    <DesktopRow
                      key={employee.id}
                      employee={employee}
                      capabilities={capabilities}
                      open={setDialog}
                    />
                  ))}
                </tbody>
              </table>
            </div>
            <div className="divide-y divide-border lg:hidden">
              {items.map((employee) => (
                <MobileCard
                  key={employee.id}
                  employee={employee}
                  capabilities={capabilities}
                  open={setDialog}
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

      {dialog ? (
        <FuncionarioDialog
          mode={dialog}
          references={references}
          onClose={closeDialog}
        />
      ) : null}
    </PageContainer>
  );
}

const filterClass =
  "h-11 w-full rounded-xl border border-border-strong bg-surface px-3 text-sm text-secondary outline-none focus:border-focus focus:ring-4 focus:ring-focus/25";

function DesktopRow({
  employee,
  capabilities,
  open,
}: {
  employee: FuncionarioPresentation;
  capabilities: FuncionarioCapabilities;
  open(value: FuncionarioDialogMode): void;
}) {
  const active = activeLink(employee);
  const movement = active?.movimentacoes.find((item) => !item.fimEm);
  return (
    <tr>
      <td className="px-5 py-4">
        <p className="font-semibold text-foreground">{employee.nome}</p>
        <p className="mt-1 text-xs text-muted">
          {formatCpf(employee.cpf)} · {employee.idade} anos
        </p>
      </td>
      <td className="px-5 py-4 text-secondary">
        {active?.codigo ?? lastLink(employee)?.codigo ?? "Sem vínculo"}
      </td>
      <td className="px-5 py-4">
        <StatusBadge active={Boolean(active)} />
      </td>
      <td className="px-5 py-4 text-secondary">
        {movement?.cargo?.nome ?? "Não informado"}
      </td>
      <td className="px-5 py-4 text-secondary">
        {movement?.contrato?.nome ?? "Não informado"}
      </td>
      <td className="px-5 py-4">
        <EmployeeActions
          employee={employee}
          capabilities={capabilities}
          open={open}
        />
      </td>
    </tr>
  );
}

function MobileCard({
  employee,
  capabilities,
  open,
}: {
  employee: FuncionarioPresentation;
  capabilities: FuncionarioCapabilities;
  open(value: FuncionarioDialogMode): void;
}) {
  const active = activeLink(employee);
  const movement = active?.movimentacoes.find((item) => !item.fimEm);
  return (
    <article className="space-y-4 p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold text-foreground">{employee.nome}</h2>
          <p className="mt-1 text-sm text-muted">
            {formatCpf(employee.cpf)} · {active?.codigo ?? "Sem vínculo ativo"}
          </p>
        </div>
        <StatusBadge active={Boolean(active)} />
      </div>
      <dl className="grid grid-cols-2 gap-3 text-sm">
        <div>
          <dt className="text-xs text-muted">Cargo atual</dt>
          <dd className="mt-1 font-medium text-secondary">
            {movement?.cargo?.nome ?? "Não informado"}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted">Centro de custo</dt>
          <dd className="mt-1 font-medium text-secondary">
            {movement?.contrato?.nome ?? "Não informado"}
          </dd>
        </div>
      </dl>
      <EmployeeActions
        employee={employee}
        capabilities={capabilities}
        open={open}
      />
    </article>
  );
}

function StatusBadge({ active }: { active: boolean }) {
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${active ? "bg-accent-soft text-accent-foreground" : "bg-surface-strong text-secondary"}`}
    >
      {active ? "Ativo" : "Sem vínculo ativo"}
    </span>
  );
}

function EmployeeActions({
  employee,
  capabilities,
  open,
}: {
  employee: FuncionarioPresentation;
  capabilities: FuncionarioCapabilities;
  open(value: FuncionarioDialogMode): void;
}) {
  const active = activeLink(employee);
  return (
    <div className="flex flex-wrap items-center justify-end gap-1">
      <Action
        icon={IconEye}
        label="Visualizar"
        onClick={() => open({ type: "DETALHES", funcionario: employee })}
      />
      {capabilities.editar ? (
        <Action
          icon={IconEdit}
          label="Editar pessoa"
          onClick={() => open({ type: "EDITAR_PESSOA", funcionario: employee })}
        />
      ) : null}
      {active && capabilities.editar ? (
        <>
          <Action
            icon={IconEdit}
            label="Editar vínculo"
            onClick={() =>
              open({
                type: "EDITAR_VINCULO",
                funcionario: employee,
                vinculo: active,
              })
            }
          />
          <Action
            icon={IconArrowsExchange}
            label="Alterar lotação"
            onClick={() =>
              open({ type: "LOTACAO", funcionario: employee, vinculo: active })
            }
          />
        </>
      ) : null}
      {active && capabilities.desligar ? (
        <Action
          icon={IconUserMinus}
          label="Desligar"
          onClick={() =>
            open({ type: "DESLIGAR", funcionario: employee, vinculo: active })
          }
          danger
        />
      ) : null}
      {!active && capabilities.readmitir ? (
        <Action
          icon={IconUserCheck}
          label="Readmitir"
          onClick={() => open({ type: "READMITIR", funcionario: employee })}
        />
      ) : null}
    </div>
  );
}

function Action({
  icon: Icon,
  label,
  onClick,
  danger = false,
}: {
  icon: typeof IconEye;
  label: string;
  onClick(): void;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex h-9 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-xs font-semibold hover:bg-surface-strong active:translate-y-px ${danger ? "text-danger-foreground" : "text-secondary"}`}
    >
      <Icon aria-hidden="true" size={16} />
      {label}
    </button>
  );
}

function Pagination({
  pagina,
  totalPages,
  filters,
}: {
  pagina: number;
  totalPages: number;
  filters: {
    busca: string;
    situacao: string;
    cargoId: string | null;
    contratoId: string | null;
  };
}) {
  const href = (next: number) => {
    const params = new URLSearchParams();
    if (filters.busca) params.set("busca", filters.busca);
    if (filters.situacao !== "TODOS") params.set("situacao", filters.situacao);
    if (filters.cargoId) params.set("cargoId", filters.cargoId);
    if (filters.contratoId) params.set("contratoId", filters.contratoId);
    params.set("pagina", String(next));
    return `/rh-dp/funcionarios?${params}`;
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

function activeLink(employee: FuncionarioPresentation) {
  return employee.vinculos.find((link) => !link.dataDesligamento);
}
function lastLink(employee: FuncionarioPresentation) {
  return employee.vinculos[0];
}
function formatCpf(cpf: string) {
  return cpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
}
