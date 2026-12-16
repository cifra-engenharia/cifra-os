"use client";

import { LoadingLabel } from "@/components/ui/loading-indicator";
import { AccessContextField } from "@/modules/auth/incorporacao/incorporacao.client";

import { useActionState, useEffect, useState } from "react";
import { useFormStatus } from "react-dom";

import {
  IconBuildingCommunity,
  IconEdit,
  IconPlus,
  IconPower,
  IconRefresh,
  IconSearch,
} from "@tabler/icons-react";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PageContainer } from "@/core/layout/page-container";
import { toast } from "@/components/ui/toast";

import { INITIAL_CLIENTE_ACTION_STATE } from "../clientes.action-state";
import {
  inactivateClienteAction,
  reactivateClienteAction,
} from "../clientes.actions";
import { clienteQueryKeys } from "../clientes.queries";
import { ClienteFormDialog, type EditableCliente } from "./cliente-form-dialog";

export type ClienteListItem = EditableCliente & { ativo: boolean };

export type ClienteCapabilities = {
  criar: boolean;
  editar: boolean;
  inativar: boolean;
  reativar: boolean;
};

export type ClientesPageData = {
  items: ClienteListItem[];
  total: number;
  pagina: number;
  totalPages: number;
  busca: string;
  status: "TODOS" | "ATIVO" | "INATIVO";
};

export function ClientesPageContent({
  items,
  total,
  pagina,
  totalPages,
  busca,
  status,
  capabilities,
}: ClientesPageData & { capabilities: ClienteCapabilities }) {
  const router = useRouter();
  const [formCliente, setFormCliente] = useState<
    EditableCliente | null | false
  >(false);
  const [statusCliente, setStatusCliente] = useState<ClienteListItem | null>(
    null,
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
    router.push(`/licitacoes/clientes${query ? `?${query}` : ""}`);
  };

  const completeAction = () => {
    setFormCliente(false);
    setStatusCliente(null);
  };
  const hasFilters = Boolean(busca) || status !== "TODOS";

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
                <BreadcrumbPage>Clientes</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-foreground">
            Clientes
          </h1>
          <p className="mt-1 text-sm text-muted">
            Consulte e mantenha os clientes utilizados nos contratos.
          </p>
        </div>
        {capabilities.criar ? (
          <button
            type="button"
            onClick={() => setFormCliente(null)}
            className="inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xl bg-accent px-5 text-sm font-bold text-accent-contrast hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-focus/35"
          >
            <IconPlus aria-hidden="true" size={19} />
            Novo cliente
          </button>
        ) : null}
      </header>

      <form
        onSubmit={submitFilters}
        className="grid gap-3 rounded-2xl border border-border bg-surface p-4 sm:grid-cols-[1fr_180px_auto]"
      >
        <label className="relative">
          <span className="sr-only">Buscar por nome</span>
          <IconSearch
            aria-hidden="true"
            size={18}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-muted"
          />
          <input
            name="busca"
            defaultValue={busca}
            placeholder="Buscar por nome"
            maxLength={200}
            className="h-11 w-full rounded-xl border border-border-strong pl-10 pr-3 text-sm outline-none focus:border-focus focus:ring-4 focus:ring-focus/25"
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
        <button className="h-11 cursor-pointer rounded-xl border border-border-strong px-5 text-sm font-semibold text-secondary hover:bg-surface-muted">
          Filtrar
        </button>
      </form>

      <section className="overflow-hidden rounded-2xl border border-border bg-surface">
        <div className="flex items-center gap-3 border-b border-border px-5 py-4">
          <span className="grid size-9 place-items-center rounded-lg bg-accent-soft text-accent-foreground">
            <IconBuildingCommunity aria-hidden="true" size={19} />
          </span>
          <p className="text-sm font-semibold text-foreground">
            {total}{" "}
            {total === 1 ? "cliente encontrado" : "clientes encontrados"}
          </p>
        </div>

        {items.length === 0 ? (
          <div className="grid min-h-64 place-items-center px-6 text-center">
            <div>
              <IconBuildingCommunity
                aria-hidden="true"
                size={30}
                className="mx-auto text-disabled"
              />
              <h2 className="mt-3 font-semibold text-foreground">
                {hasFilters
                  ? "Nenhum cliente corresponde aos filtros"
                  : "Nenhum cliente cadastrado"}
              </h2>
              <p className="mt-1 text-sm text-muted">
                {hasFilters
                  ? "Ajuste a busca ou o filtro de status."
                  : "Cadastre o primeiro cliente para começar."}
              </p>
            </div>
          </div>
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="table-auto w-full min-w-[620px] text-left text-sm">
                <thead className="bg-surface-muted text-xs uppercase tracking-wide text-muted">
                  <tr>
                    <th className="w-auto px-5 py-3 font-semibold">Nome</th>
                    <th className="w-auto px-5 py-3 font-semibold">Status</th>
                    <th className="w-px whitespace-nowrap px-5 py-3 text-left font-semibold">
                      Ações
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {items.map((cliente) => (
                    <ClienteRow
                      key={cliente.id}
                      cliente={cliente}
                      capabilities={capabilities}
                      onEdit={() => setFormCliente(cliente)}
                      onChangeStatus={() => setStatusCliente(cliente)}
                    />
                  ))}
                </tbody>
              </table>
            </div>
            <div className="divide-y divide-border md:hidden">
              {items.map((cliente) => (
                <ClienteMobileCard
                  key={cliente.id}
                  cliente={cliente}
                  capabilities={capabilities}
                  onEdit={() => setFormCliente(cliente)}
                  onChangeStatus={() => setStatusCliente(cliente)}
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

      {formCliente !== false ? (
        <ClienteFormDialog
          key={formCliente?.id ?? "new"}
          cliente={formCliente}
          onClose={() => setFormCliente(false)}
          onSuccess={completeAction}
        />
      ) : null}

      {statusCliente ? (
        <ClienteStatusDialog
          key={`${statusCliente.id}-${statusCliente.versao}`}
          cliente={statusCliente}
          onClose={() => setStatusCliente(null)}
          onSuccess={completeAction}
        />
      ) : null}
    </PageContainer>
  );
}

function ClienteRow({
  cliente,
  capabilities,
  onEdit,
  onChangeStatus,
}: ClienteItemProps) {
  return (
    <tr>
      <td className="px-5 py-4 font-semibold text-foreground">
        {cliente.nome}
      </td>
      <td className="px-5 py-4">
        <StatusBadge active={cliente.ativo} />
      </td>
      <td className="w-px whitespace-nowrap px-5 py-4">
        <div className="flex justify-start">
          <ClienteActions
            cliente={cliente}
            capabilities={capabilities}
            onEdit={onEdit}
            onChangeStatus={onChangeStatus}
          />
        </div>
      </td>
    </tr>
  );
}

function ClienteMobileCard({
  cliente,
  capabilities,
  onEdit,
  onChangeStatus,
}: ClienteItemProps) {
  return (
    <article className="space-y-3 p-5">
      <div className="flex items-start justify-between gap-3">
        <h2 className="font-semibold text-foreground">{cliente.nome}</h2>
        <StatusBadge active={cliente.ativo} />
      </div>
      <ClienteActions
        cliente={cliente}
        capabilities={capabilities}
        onEdit={onEdit}
        onChangeStatus={onChangeStatus}
      />
    </article>
  );
}

type ClienteItemProps = {
  cliente: ClienteListItem;
  capabilities: ClienteCapabilities;
  onEdit(): void;
  onChangeStatus(): void;
};

function StatusBadge({ active }: { active: boolean }) {
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${active ? "bg-accent-soft text-accent-foreground" : "bg-surface-strong text-secondary"}`}
    >
      {active ? "Ativo" : "Inativo"}
    </span>
  );
}

function ClienteActions({
  cliente,
  capabilities,
  onEdit,
  onChangeStatus,
}: ClienteItemProps) {
  const canChange = cliente.ativo
    ? capabilities.inativar
    : capabilities.reativar;
  return (
    <div className="flex items-center justify-end gap-2">
      {cliente.ativo && capabilities.editar ? (
        <button
          type="button"
          onClick={onEdit}
          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs font-semibold text-secondary hover:bg-surface-strong"
        >
          <IconEdit aria-hidden="true" size={16} />
          Editar
        </button>
      ) : null}
      {canChange ? (
        <button
          type="button"
          onClick={onChangeStatus}
          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs font-semibold text-secondary hover:bg-surface-strong"
        >
          {cliente.ativo ? (
            <IconPower aria-hidden="true" size={17} />
          ) : (
            <IconRefresh aria-hidden="true" size={16} />
          )}
          {cliente.ativo ? "Inativar" : "Reativar"}
        </button>
      ) : null}
    </div>
  );
}

function ClienteStatusDialog({
  cliente,
  onClose,
  onSuccess,
}: {
  cliente: ClienteListItem;
  onClose(): void;
  onSuccess(): void;
}) {
  const queryClient = useQueryClient();
  const action = cliente.ativo
    ? inactivateClienteAction
    : reactivateClienteAction;
  const [state, formAction] = useActionState(
    action,
    INITIAL_CLIENTE_ACTION_STATE,
  );
  const operation = cliente.ativo ? "inativação" : "reativação";
  const verb = cliente.ativo ? "Inativar" : "Reativar";

  useEffect(() => {
    if (state.status === "ERRO") {
      toast.error(state.mensagem);
      return;
    }
    if (state.status !== "SUCESSO") return;
    void queryClient.invalidateQueries({ queryKey: clienteQueryKeys.all });
    toast.success(state.mensagem);
    onSuccess();
  }, [onSuccess, queryClient, state]);

  return (
    <div className="fixed inset-0 z-[85] grid place-items-center bg-overlay p-4">
      <section
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="cliente-status-title"
        aria-describedby="cliente-status-description"
        className="w-full max-w-md rounded-2xl border border-border bg-surface p-6 shadow-2xl shadow-slate-950/20"
      >
        <h2
          id="cliente-status-title"
          className="text-xl font-semibold text-foreground"
        >
          {verb} cliente?
        </h2>
        <p
          id="cliente-status-description"
          className="mt-3 text-sm text-secondary"
        >
          Confirme a {operation} de <strong>{cliente.nome}</strong>.
        </p>
        <form action={formAction} className="mt-6">
          <AccessContextField />
          <input type="hidden" name="id" value={cliente.id} />
          <input type="hidden" name="versao" value={cliente.versao} />
          <div className="flex justify-end gap-3 border-t border-border pt-5">
            <button
              type="button"
              onClick={onClose}
              className="h-10 cursor-pointer rounded-xl px-4 text-sm font-semibold text-secondary hover:bg-surface-strong"
            >
              Cancelar
            </button>
            <StatusSubmitButton
              label={`Confirmar ${operation}`}
              active={cliente.ativo}
            />
          </div>
        </form>
      </section>
    </div>
  );
}

function StatusSubmitButton({
  label,
  active,
}: {
  label: string;
  active: boolean;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className={`h-10 min-w-40 cursor-pointer rounded-xl px-4 text-sm font-bold disabled:cursor-wait disabled:opacity-60 ${active ? "bg-danger text-danger-contrast hover:bg-danger-hover" : "bg-accent text-accent-contrast hover:bg-accent-hover"}`}
    >
      {pending ? <LoadingLabel>Aguarde...</LoadingLabel> : label}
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
    return `/licitacoes/clientes?${params}`;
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
