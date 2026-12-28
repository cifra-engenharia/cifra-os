"use client";

import Link from "next/link";
import { parametrosListaUsuarios } from "../usuarios-lista-parametros";
import { useRouter } from "next/navigation";
import { useIncorporacao } from "@/modules/auth/incorporacao/incorporacao.client";
import { useUsuarioPerfisAction } from "@/modules/gti/components/usuario-perfis-editor";
import { TableRowActions } from "@/components/ui/table-row-actions";
import {
  IconSearch,
  IconUserShield,
  IconMail,
  IconUserCog,
  IconArrowsExchange,
} from "@tabler/icons-react";

import { PageContainer } from "@/core/layout/page-container";
import { Combobox } from "@/components/ui/combobox";
import { UsuarioAvatar } from "@/components/ui/usuario-avatar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import type { UsuarioPresentation } from "../usuarios.presentation";
import { UsuarioDetailDrawer } from "./usuario-detail-drawer";
import { UltimoLogin } from "./ultimo-login";
import { CriarUsuarioDialog } from "./criar-usuario-dialog";
import { useUsuarioStatusAction } from "./usuario-status-dialog";
import { useUsuarioEmailAction } from "./usuario-email-dialog";

export type UsuariosPageData = {
  items: UsuarioPresentation[];
  references: {
    perfis: Array<{ id: string; nome: string }>;
    funcionarios: Array<{ id: string; nome: string; disponivel: boolean }>;
  };
  total: number;
  pagina: number;
  totalPages: number;
  filters: {
    busca: string;
    status: "TODOS" | "ATIVO" | "INATIVO" | "AGUARDANDO_ACESSO";
    tipo: "TODOS" | "ADMIN" | "REGULAR";
    perfilId: string | null;
    funcionarioId: string | null;
  };
  capabilities: {
    criar: boolean;
    editar: boolean;
    alterarStatus: boolean;
    gerenciarPerfis: boolean;
  };
};

export function UsuariosPageContent({
  items,
  references,
  total,
  pagina,
  totalPages,
  filters,
  capabilities,
  abrirCriacao = false,
  origem = "administracao",
}: UsuariosPageData & {
  abrirCriacao?: boolean;
  origem?: "administracao" | "gti";
}) {
  const router = useRouter();
  const caminhoLista = `/${origem}/usuarios`;
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const params = new URLSearchParams();
    for (const name of [
      "busca",
      "status",
      "tipo",
      "perfilId",
      "funcionarioId",
    ] as const) {
      const value = String(data.get(name) ?? "").trim();
      if (value && value !== "TODOS") params.set(name, value);
    }
    router.push(`${caminhoLista}${params.size ? `?${params}` : ""}`);
  }
  return (
    <PageContainer>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Usuários
          </h1>
          <p className="mt-1 text-sm text-muted">
            Consulte usuários, vínculos e acessos administrativos.
          </p>
        </div>
        {capabilities.criar ? (
          <CriarUsuarioDialog
            references={references}
            initialOpen={abrirCriacao}
          />
        ) : null}
      </header>
      <form
        onSubmit={submit}
        className="mt-6 grid gap-3 rounded-2xl border border-border bg-surface p-4 md:grid-cols-2 xl:grid-cols-6"
      >
        <label className="relative xl:col-span-2">
          <span className="sr-only">Buscar por nome ou e-mail</span>
          <IconSearch
            aria-hidden="true"
            size={18}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-muted"
          />
          <input
            name="busca"
            defaultValue={filters.busca}
            placeholder="Nome ou e-mail"
            className="h-11 w-full rounded-xl border border-border-strong bg-surface pl-10 pr-3 text-sm text-secondary outline-none focus:border-focus focus:ring-4 focus:ring-focus/25"
          />
        </label>
        <FilterSelect
          name="status"
          label="Filtrar por status"
          value={filters.status}
          options={[
            ["TODOS", "Todos os status"],
            ["ATIVO", "Ativo"],
            ["INATIVO", "Inativo"],
            ["AGUARDANDO_ACESSO", "Aguardando acesso"],
          ]}
        />
        <FilterSelect
          name="tipo"
          label="Filtrar por tipo"
          value={filters.tipo}
          options={[
            ["TODOS", "Todos os tipos"],
            ["ADMIN", "Administrador"],
            ["REGULAR", "Regular"],
          ]}
        />
        <Combobox
          key={`perfil-${filters.perfilId ?? "todos"}`}
          name="perfilId"
          ariaLabel="Filtrar por perfil"
          defaultValue={filters.perfilId ?? ""}
          placeholder="Todos os perfis"
          searchPlaceholder="Buscar perfil..."
          emptyMessage="Nenhum perfil encontrado."
          options={[
            { value: "", label: "Todos os perfis" },
            ...references.perfis.map((item) => ({
              value: item.id,
              label: item.nome,
            })),
          ]}
        />
        <Combobox
          key={`funcionario-${filters.funcionarioId ?? "todos"}`}
          name="funcionarioId"
          ariaLabel="Filtrar por funcionário"
          defaultValue={filters.funcionarioId ?? ""}
          placeholder="Todos os funcionários"
          searchPlaceholder="Buscar funcionário..."
          emptyMessage="Nenhum funcionário encontrado."
          options={[
            { value: "", label: "Todos os funcionários" },
            ...references.funcionarios.map((item) => ({
              value: item.id,
              label: item.nome,
            })),
          ]}
        />
        <button className="h-11 rounded-xl border border-border-strong px-5 text-sm font-semibold text-secondary hover:bg-surface-muted">
          Filtrar
        </button>
      </form>
      <section className="mt-6 overflow-hidden rounded-2xl border border-border bg-surface">
        <div className="border-b border-border px-5 py-4 text-sm font-semibold text-foreground">
          {total} {total === 1 ? "usuário encontrado" : "usuários encontrados"}
        </div>
        {items.length === 0 ? (
          <p className="px-5 py-16 text-center text-sm text-muted">
            Nenhum usuário encontrado.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1050px] text-left text-sm">
              <thead className="bg-surface-muted text-xs uppercase tracking-wide text-muted">
                <tr>
                  <th className="px-5 py-3">Usuário</th>
                  <th className="px-5 py-3">Funcionário</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Tipo</th>
                  <th className="px-5 py-3">Perfis ativos</th>
                  <th className="px-5 py-3">Último login</th>
                  <th className="px-5 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {items.map((item) => (
                  <tr
                    key={item.id}
                    className="has-[[aria-haspopup=menu][aria-expanded=true]]:bg-surface-muted"
                  >
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <UsuarioAvatar
                          fotoId={item.fotoId}
                          nome={item.nome ?? item.email}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="font-semibold text-foreground">
                            {item.nome ?? "Sem funcionário vinculado"}
                          </p>
                          <p className="mt-1 text-xs text-muted">
                            {item.email}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-4 text-secondary">
                      {item.funcionario?.nome ?? "Não vinculado"}
                    </td>
                    <td className="px-5 py-4">
                      <Badge status={item.status} />
                    </td>
                    <td className="px-5 py-4 text-secondary">
                      {item.tipo === "ADMIN" ? "Administrador" : "Regular"}
                    </td>
                    <td className="px-5 py-4 text-secondary">
                      {item.perfis
                        .filter((perfil) => perfil.ativo)
                        .map((perfil) => perfil.nome)
                        .join(", ") || "Sem perfil ativo"}
                    </td>
                    <td className="px-5 py-4 text-secondary">
                      <UltimoLogin value={item.ultimoLogin} />
                    </td>
                    <td className="px-5 py-4 text-right">
                      <UserActions item={item} capabilities={capabilities} funcionarios={references.funcionarios} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {totalPages > 1 ? (
          <Pagination
            caminhoLista={caminhoLista}
            pagina={pagina}
            totalPages={totalPages}
            filters={filters}
          />
        ) : null}
      </section>
    </PageContainer>
  );
}

function FilterSelect({
  name,
  label,
  value,
  options,
}: {
  name: string;
  label: string;
  value: string;
  options: Array<[string, string]>;
}) {
  return (
    <Select name={name} defaultValue={value}>
      <SelectTrigger aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map(([key, text]) => (
          <SelectItem key={key} value={key}>
            {text}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
function Badge({ status }: { status: UsuarioPresentation["status"] }) {
  const colors = {
    ATIVO: "bg-success-soft text-success-foreground",
    INATIVO: "bg-danger-soft text-danger-foreground",
    AGUARDANDO_ACESSO: "bg-accent-soft text-accent-foreground",
  };
  return (
    <span
      className={`rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${colors[status]}`}
    >
      {labelStatus(status)}
    </span>
  );
}
function labelStatus(status: UsuariosPageData["filters"]["status"]) {
  return status === "AGUARDANDO_ACESSO"
    ? "Aguardando acesso"
    : status === "ATIVO"
      ? "Ativo"
      : "Inativo";
}
function UserActions({
  funcionarios,
  item,
  capabilities,
}: {
  funcionarios: UsuariosPageData["references"]["funcionarios"];
  item: UsuarioPresentation;
  capabilities: UsuariosPageData["capabilities"];
}) {
  const profiles = useUsuarioPerfisAction(item.id);
  const status = useUsuarioStatusAction(item.id);
  const email = useUsuarioEmailAction(item.id);
  const access = useIncorporacao(item.id);
  const regular = item.tipo === "REGULAR";
  const name = item.nome ?? item.email;
  return (
    <>
      <TableRowActions
        name={name}
        primary={<UsuarioDetailDrawer id={item.id} label={name} funcionarios={regular && capabilities.editar ? funcionarios : undefined} />}
        actions={[
          capabilities.gerenciarPerfis && {
            label: "Gerenciar perfis",
            icon: IconUserShield,
            onSelect: profiles.onSelect,
          },
          regular &&
            capabilities.editar && {
              label: "Alterar e-mail",
              icon: IconMail,
              onSelect: email.onSelect,
            },
          item.podeIncorporar && {
            label: "Incorporar",
            icon: IconArrowsExchange,
            disabled: access.pending,
            onSelect: () => void access.change(),
          },
          regular &&
            capabilities.alterarStatus && {
              label: "Alterar status",
              icon: IconUserCog,
              onSelect: status.onSelect,
            },
        ]}
      />
      {capabilities.gerenciarPerfis && profiles.content}
      {regular && capabilities.editar && email.content}
      {regular && capabilities.alterarStatus && status.content}
      {item.podeIncorporar && access.error && (
        <p role="alert" className="mt-1 text-sm text-danger-foreground">
          {access.error}
        </p>
      )}
    </>
  );
}

function Pagination({
  caminhoLista,
  pagina,
  totalPages,
  filters,
}: {
  pagina: number;
  totalPages: number;
  caminhoLista: string;
  filters: UsuariosPageData["filters"];
}) {
  const href = (next: number) => {
    const params = parametrosListaUsuarios({ ...filters, pagina: next });
    return `${caminhoLista}?${params}`;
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
            className="rounded-lg border border-border px-3 py-2 font-semibold text-secondary"
          >
            Anterior
          </Link>
        ) : null}
        {pagina < totalPages ? (
          <Link
            href={href(pagina + 1)}
            className="rounded-lg border border-border px-3 py-2 font-semibold text-secondary"
          >
            Próxima
          </Link>
        ) : null}
      </div>
    </div>
  );
}
