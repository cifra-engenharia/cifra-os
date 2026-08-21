"use client";

import { useActionState, useEffect, useState } from "react";
import { useFormStatus } from "react-dom";

import {
  IconBriefcase,
  IconEdit,
  IconPlus,
  IconRefresh,
  IconSearch,
  IconToggleLeft,
} from "@tabler/icons-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { PageContainer } from "@/core/layout/page-container";

import {
  inactivateCargoAction,
  reactivateCargoAction,
} from "../cargos.actions";
import { INITIAL_CARGO_ACTION_STATE } from "../cargos.action-state";
import { CARGO_CATEGORY_LABELS } from "../cargos.constants";
import { cargoQueryKeys } from "../cargos.queries";
import { funcionarioQueryKeys } from "../../funcionarios/funcionarios.queries";
import { CargoFormDialog, type EditableCargo } from "./cargo-form-dialog";

export type CargoListItem = EditableCargo & { ativo: boolean };

export type CargoCapabilities = {
  criar: boolean;
  editar: boolean;
  inativar: boolean;
  reativar: boolean;
};

export type CargosPageData = {
  items: CargoListItem[];
  total: number;
  pagina: number;
  totalPages: number;
  busca: string;
  status: "TODOS" | "ATIVO" | "INATIVO";
};

export function CargosPageContent({
  items,
  total,
  pagina,
  totalPages,
  busca,
  status,
  capabilities,
}: CargosPageData & { capabilities: CargoCapabilities }) {
  const router = useRouter();
  const [dialogCargo, setDialogCargo] = useState<EditableCargo | null | false>(
    false,
  );

  const submitFilters = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const params = new URLSearchParams();
    const nextSearch = String(data.get("busca") ?? "").trim();
    const nextStatus = String(data.get("status") ?? "TODOS");
    if (nextSearch) params.set("busca", nextSearch);
    if (nextStatus !== "TODOS") params.set("status", nextStatus);
    const query = params.toString();
    router.push(`/rh-dp/cargos${query ? `?${query}` : ""}`);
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
                <BreadcrumbPage>Cargos</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-[#19191a]">
            Cargos
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Organize as categorias funcionais disponíveis para os funcionários.
          </p>
        </div>
        {capabilities.criar ? (
          <button
            type="button"
            onClick={() => setDialogCargo(null)}
            className="inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 text-sm font-bold text-slate-950 hover:bg-amber-300 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-500/25"
          >
            <IconPlus aria-hidden="true" size={19} />
            Novo cargo
          </button>
        ) : null}
      </header>

      <form
        onSubmit={submitFilters}
        className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-[1fr_180px_auto]"
      >
        <label className="relative">
          <span className="sr-only">Buscar por nome</span>
          <IconSearch
            aria-hidden="true"
            size={18}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            name="busca"
            defaultValue={busca}
            placeholder="Buscar por nome"
            className="h-11 w-full rounded-xl border border-slate-300 pl-10 pr-3 text-sm outline-none focus:border-amber-600 focus:ring-4 focus:ring-amber-500/15"
          />
        </label>
        <Select name="status" defaultValue={status}>
          <SelectTrigger aria-label="Filtrar por status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="TODOS">Todos os status</SelectItem>
            <SelectItem value="ATIVO">Ativos</SelectItem>
            <SelectItem value="INATIVO">Inativos</SelectItem>
          </SelectContent>
        </Select>
        <button className="h-11 cursor-pointer rounded-xl border border-slate-300 px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50">
          Filtrar
        </button>
      </form>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="grid size-9 place-items-center rounded-lg bg-amber-50 text-amber-800">
              <IconBriefcase aria-hidden="true" size={19} />
            </span>
            <p className="text-sm font-semibold text-[#19191a]">
              {total} {total === 1 ? "cargo encontrado" : "cargos encontrados"}
            </p>
          </div>
        </div>

        {items.length === 0 ? (
          <div className="grid min-h-64 place-items-center px-6 text-center">
            <div>
              <IconBriefcase
                aria-hidden="true"
                size={30}
                className="mx-auto text-slate-300"
              />
              <h2 className="mt-3 font-semibold text-[#19191a]">
                Nenhum cargo encontrado
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Ajuste os filtros ou cadastre um novo cargo.
              </p>
            </div>
          </div>
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Nome</th>
                    <th className="px-5 py-3 font-semibold">Categoria</th>
                    <th className="px-5 py-3 font-semibold">Status</th>
                    <th className="px-5 py-3 text-right font-semibold">
                      Ações
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((cargo) => (
                    <CargoRow
                      key={cargo.id}
                      cargo={cargo}
                      capabilities={capabilities}
                      onEdit={() => setDialogCargo(cargo)}
                    />
                  ))}
                </tbody>
              </table>
            </div>
            <div className="divide-y divide-slate-100 md:hidden">
              {items.map((cargo) => (
                <CargoMobileCard
                  key={cargo.id}
                  cargo={cargo}
                  capabilities={capabilities}
                  onEdit={() => setDialogCargo(cargo)}
                />
              ))}
            </div>
          </>
        )}

        {totalPages > 1 ? (
          <Pagination
            pagina={pagina}
            totalPages={totalPages}
            busca={busca}
            status={status}
          />
        ) : null}
      </section>

      {dialogCargo !== false ? (
        <CargoFormDialog
          key={dialogCargo?.id ?? "new"}
          cargo={dialogCargo}
          onClose={() => setDialogCargo(false)}
        />
      ) : null}
    </PageContainer>
  );
}

function CargoRow({
  cargo,
  capabilities,
  onEdit,
}: {
  cargo: CargoListItem;
  capabilities: CargoCapabilities;
  onEdit(): void;
}) {
  return (
    <tr>
      <td className="px-5 py-4 font-semibold text-[#19191a]">{cargo.nome}</td>
      <td className="px-5 py-4 text-slate-600">
        {CARGO_CATEGORY_LABELS[cargo.categoria]}
      </td>
      <td className="px-5 py-4">
        <StatusBadge active={cargo.ativo} />
      </td>
      <td className="px-5 py-4">
        <CargoActions
          cargo={cargo}
          capabilities={capabilities}
          onEdit={onEdit}
        />
      </td>
    </tr>
  );
}

function CargoMobileCard({
  cargo,
  capabilities,
  onEdit,
}: {
  cargo: CargoListItem;
  capabilities: CargoCapabilities;
  onEdit(): void;
}) {
  return (
    <article className="space-y-3 p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold text-[#19191a]">{cargo.nome}</h2>
          <p className="mt-1 text-sm text-slate-500">
            {CARGO_CATEGORY_LABELS[cargo.categoria]}
          </p>
        </div>
        <StatusBadge active={cargo.ativo} />
      </div>
      <CargoActions cargo={cargo} capabilities={capabilities} onEdit={onEdit} />
    </article>
  );
}

function StatusBadge({ active }: { active: boolean }) {
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${active ? "bg-amber-100 text-amber-900" : "bg-slate-100 text-slate-600"}`}
    >
      {active ? "Ativo" : "Inativo"}
    </span>
  );
}

function CargoActions({
  cargo,
  capabilities,
  onEdit,
}: {
  cargo: CargoListItem;
  capabilities: CargoCapabilities;
  onEdit(): void;
}) {
  const action = cargo.ativo ? inactivateCargoAction : reactivateCargoAction;
  const canChange = cargo.ativo ? capabilities.inativar : capabilities.reativar;
  return (
    <div className="flex items-center justify-end gap-2">
      {capabilities.editar ? (
        <button
          type="button"
          onClick={onEdit}
          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs font-semibold text-slate-600 hover:bg-slate-100"
        >
          <IconEdit aria-hidden="true" size={16} />
          Editar
        </button>
      ) : null}
      {canChange ? <StatusActionForm cargo={cargo} action={action} /> : null}
    </div>
  );
}

function StatusActionForm({
  cargo,
  action,
}: {
  cargo: CargoListItem;
  action: typeof inactivateCargoAction;
}) {
  const queryClient = useQueryClient();
  const [state, formAction] = useActionState(
    action,
    INITIAL_CARGO_ACTION_STATE,
  );
  useEffect(() => {
    if (state.status !== "SUCESSO") return;
    void queryClient.invalidateQueries({ queryKey: cargoQueryKeys.all });
    void queryClient.invalidateQueries({ queryKey: funcionarioQueryKeys.all });
  }, [queryClient, state.status]);

  return (
    <form action={formAction} className="text-right">
      <input type="hidden" name="id" value={cargo.id} />
      <input type="hidden" name="versao" value={cargo.versao} />
      <StatusSubmitButton active={cargo.ativo} />
      {state.status === "ERRO" ? (
        <span
          className="mt-1 block max-w-52 text-xs font-medium text-red-700"
          role="alert"
        >
          {state.mensagem}
        </span>
      ) : null}
    </form>
  );
}

function StatusSubmitButton({ active }: { active: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs font-semibold text-slate-600 hover:bg-slate-100 disabled:cursor-wait disabled:opacity-50"
    >
      {active ? (
        <IconToggleLeft aria-hidden="true" size={17} />
      ) : (
        <IconRefresh aria-hidden="true" size={16} />
      )}
      {pending ? "Aguarde..." : active ? "Inativar" : "Reativar"}
    </button>
  );
}

function Pagination({
  pagina,
  totalPages,
  busca,
  status,
}: {
  pagina: number;
  totalPages: number;
  busca: string;
  status: string;
}) {
  const href = (nextPage: number) => {
    const params = new URLSearchParams();
    if (busca) params.set("busca", busca);
    if (status !== "TODOS") params.set("status", status);
    params.set("pagina", String(nextPage));
    return `/rh-dp/cargos?${params}`;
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
