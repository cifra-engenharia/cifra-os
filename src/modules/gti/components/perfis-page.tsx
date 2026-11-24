"use client";

import { useState } from "react";
import Link from "next/link";
import { IconLoader2 } from "@tabler/icons-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { PageContainer } from "@/core/layout/page-container";
import {
  QueryPageError,
  QueryPageLoading,
} from "@/core/query/query-page-state";
import { withCorrelationId } from "@/core/http/correlation-message";
import {
  Dialog,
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
import type { PerfilService } from "@/modules/admin/perfis/perfis.service";
import { PermissoesEditor } from "./permissoes-editor";

type Perfil = {
  id: string;
  nome: string;
  descricao: string | null;
  ativo: boolean;
  versao: number;
  createdAt: string;
  updatedAt: string;
};
type Preview = Awaited<ReturnType<PerfilService["preview"]>>;
type Data = {
  items: Perfil[];
  total: number;
  pagina: number;
  totalPages: number;
  capabilities: {
    gerenciar: boolean;
    alterarStatus: boolean;
    gerenciarPermissoes: boolean;
  };
};
type Existing = Pick<Perfil, "id" | "nome" | "ativo" | "versao">;
const button =
  "rounded-xl border border-border px-4 py-2 text-sm font-semibold hover:bg-surface-alt focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-focus/35 disabled:cursor-not-allowed disabled:opacity-50";
const input =
  "mt-1 w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-focus/35";
const dialogButton = `${button} min-h-11 cursor-pointer px-5`;
const primaryButton =
  "min-h-11 cursor-pointer rounded-xl bg-accent px-5 text-sm font-semibold text-accent-contrast outline-none transition-opacity hover:opacity-90 focus-visible:ring-4 focus-visible:ring-focus/30 disabled:cursor-not-allowed disabled:opacity-50";

class RequestError extends Error {
  constructor(
    message: string,
    readonly existente?: Existing,
  ) {
    super(message);
  }
}
async function api<T>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  const response = await fetch(`/api/gti/perfis${path}`, {
    method,
    cache: "no-store",
    ...(body === undefined
      ? {}
      : {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
  });
  const data = await response.json();
  if (!response.ok)
    throw new RequestError(
      withCorrelationId(
        data.mensagem || "Não foi possível concluir a operação.",
        data.correlationId,
      ),
      data.existente,
    );
  return data;
}
const statusLabel = {
  ATIVO: "Ativo",
  INATIVO: "Inativo",
  AGUARDANDO_ACESSO: "Aguardando acesso",
};

export function PerfisPage({
  podeConsultarAcessos = false,
}: {
  podeConsultarAcessos?: boolean;
}) {
  const client = useQueryClient();
  const [filters, setFilters] = useState({
    busca: "",
    status: "TODOS",
    pagina: 1,
  });
  const [editor, setEditor] = useState<Perfil | "novo" | null>(null);
  const [permissionsEditor, setPermissionsEditor] = useState<Perfil | null>(
    null,
  );
  const [target, setTarget] = useState<Existing | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [existing, setExisting] = useState<Existing | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const query = useQuery({
    queryKey: ["admin-perfis", filters],
    queryFn: () =>
      api<Data>(
        `?${new URLSearchParams({ ...filters, pagina: String(filters.pagina) })}`,
      ),
  });

  function startEdit(value: Perfil | "novo") {
    setError("");
    setExisting(null);
    setNotice("");
    setEditor(value);
  }
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor || pending) return;
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError("");
    setExisting(null);
    try {
      const data = { nome: form.get("nome"), descricao: form.get("descricao") };
      await api(
        editor === "novo" ? "" : `/${editor.id}`,
        editor === "novo" ? "POST" : "PATCH",
        editor === "novo" ? data : { ...data, versao: editor.versao },
      );
      setEditor(null);
      setNotice("Perfil salvo.");
      await client.invalidateQueries({ queryKey: ["admin-perfis"] });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível salvar o perfil.",
      );
      if (err instanceof RequestError) setExisting(err.existente ?? null);
    } finally {
      setPending(false);
    }
  }
  async function loadPreview(value: Existing) {
    setTarget(value);
    setEditor(null);
    setPreview(null);
    setError("");
    setNotice("");
    setPending(true);
    try {
      setPreview(
        await api<Preview>(`/${value.id}/impacto`, "POST", {
          ativo: !value.ativo,
        }),
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível consultar o impacto.",
      );
    } finally {
      setPending(false);
    }
  }
  async function confirm() {
    if (!target || !preview || pending) return;
    setPending(true);
    setError("");
    try {
      await api(`/${target.id}/status`, "PATCH", {
        ativo: preview.ativo,
        versao: preview.perfil.versao,
        confirmado: true,
        impacto: preview.impacto,
      });
      setTarget(null);
      setPreview(null);
      setNotice("Status do perfil atualizado.");
      await client.invalidateQueries({ queryKey: ["admin-perfis"] });
    } catch (err) {
      setPreview(null);
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível alterar o status.",
      );
    } finally {
      setPending(false);
    }
  }

  if (query.isPending) return <QueryPageLoading label="Carregando perfis" />;
  if (query.isError)
    return (
      <QueryPageError
        message={query.error.message}
        retry={() => void query.refetch()}
      />
    );
  const data = query.data;
  return (
    <PageContainer>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Perfis e Permissões
          </h1>
          <p className="mt-1 text-sm text-muted">
            Gerencie o cadastro, a disponibilidade e as permissões dos perfis de
            acesso.
          </p>
        </div>
        {data.capabilities.gerenciar && (
          <button
            className="inline-flex h-11 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-accent px-5 text-sm font-bold text-accent-contrast hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-focus/35 active:translate-y-px"
            onClick={() => startEdit("novo")}
          >
            Criar perfil
          </button>
        )}
      </header>
      {notice && (
        <p role="status" className="mt-4 text-sm">
          {notice}
        </p>
      )}
      <form
        className="mt-6 flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          setFilters({
            busca: String(form.get("busca") ?? ""),
            status: String(form.get("status") ?? "TODOS"),
            pagina: 1,
          });
        }}
      >
        <label className="min-w-48 flex-1 text-sm">
          Buscar por nome
          <input
            className={`${input} h-11`}
            name="busca"
            maxLength={100}
            defaultValue={filters.busca}
          />
        </label>
        <div className="min-w-40">
          <label htmlFor="perfil-status" className="text-sm">
            Status
          </label>
          <Select name="status" defaultValue={filters.status}>
            <SelectTrigger id="perfil-status" className="mt-1">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="TODOS">Todos</SelectItem>
              <SelectItem value="ATIVO">Ativos</SelectItem>
              <SelectItem value="INATIVO">Inativos</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <button className={`${button} h-11 cursor-pointer`}>Buscar</button>
      </form>
      <div className="mt-6 overflow-x-auto rounded-2xl border border-border bg-surface">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Perfis cadastrados</caption>
          <thead className="border-b border-border text-muted">
            <tr>
              <th className="p-4">Nome e descrição</th>
              <th className="p-4">Status</th>
              <th className="p-4">Atualização</th>
              <th className="p-4">Ações</th>
            </tr>
          </thead>
          <tbody>
            {data.items.map((perfil) => (
              <tr
                key={perfil.id}
                className="border-b border-border last:border-0"
              >
                <td className="max-w-md break-words p-4">
                  <strong>{perfil.nome}</strong>
                  <p className="mt-1 whitespace-pre-wrap text-muted">
                    {perfil.descricao || "Sem descrição"}
                  </p>
                </td>
                <td className="p-4">{perfil.ativo ? "Ativo" : "Inativo"}</td>
                <td className="p-4">
                  <time dateTime={perfil.updatedAt}>
                    {new Date(perfil.updatedAt).toLocaleDateString("pt-BR")}
                  </time>
                  <p className="text-xs text-muted">Versão {perfil.versao}</p>
                </td>
                <td className="p-4">
                  <div className="flex flex-wrap gap-2">
                    {podeConsultarAcessos && (
                      <Link
                        className={button}
                        href={`/gti/perfis-permissoes/${perfil.id}/portais`}
                        prefetch={false}
                        aria-label={`Portais do perfil ${perfil.nome}`}
                      >
                        Portais
                      </Link>
                    )}
                    {data.capabilities.gerenciarPermissoes && (
                      <button
                        className={`${button} cursor-pointer`}
                        aria-label={`Permissões de ${perfil.nome}`}
                        onClick={() => {
                          setNotice("");
                          setPermissionsEditor(perfil);
                        }}
                      >
                        Permissões
                      </button>
                    )}
                    {data.capabilities.gerenciar && (
                      <button
                        className={`${button} cursor-pointer`}
                        onClick={() => startEdit(perfil)}
                        aria-label={`Editar ${perfil.nome}`}
                      >
                        Editar
                      </button>
                    )}
                    {data.capabilities.alterarStatus && (
                      <button
                        className={`${button} cursor-pointer`}
                        disabled={pending}
                        onClick={() => void loadPreview(perfil)}
                        aria-label={`${perfil.ativo ? "Inativar" : "Reativar"} ${perfil.nome}`}
                      >
                        {perfil.ativo ? "Inativar" : "Reativar"}
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {data.items.length === 0 && (
          <p className="p-6 text-sm text-muted">
            Nenhum perfil encontrado. Ajuste os filtros ou crie um perfil, se
            tiver permissão.
          </p>
        )}
      </div>
      <nav
        aria-label="Paginação dos perfis"
        className="mt-4 flex flex-wrap items-center justify-between gap-3"
      >
        <p className="text-sm text-muted">
          {data.total} perfis · Página {data.pagina} de {data.totalPages}
        </p>
        <div className="flex gap-2">
          <button
            className={button}
            disabled={data.pagina <= 1 || query.isFetching}
            onClick={() => setFilters({ ...filters, pagina: data.pagina - 1 })}
          >
            Anterior
          </button>
          <button
            className={button}
            disabled={data.pagina >= data.totalPages || query.isFetching}
            onClick={() => setFilters({ ...filters, pagina: data.pagina + 1 })}
          >
            Próxima
          </button>
          <button
            className={`${button} inline-flex cursor-pointer items-center gap-2`}
            disabled={query.isFetching}
            aria-busy={query.isFetching}
            onClick={() => void query.refetch()}
          >
            {query.isFetching && (
              <IconLoader2
                aria-hidden="true"
                size={16}
                className="animate-spin motion-reduce:animate-none"
              />
            )}
            Atualizar
          </button>
        </div>
      </nav>

      {permissionsEditor && (
        <PermissoesEditor
          key={permissionsEditor.id}
          perfil={permissionsEditor}
          request={api}
          onClose={() => setPermissionsEditor(null)}
          onSaved={() => {
            setPermissionsEditor(null);
            setNotice("Permissões do perfil atualizadas.");
            void client.invalidateQueries({ queryKey: ["admin-perfis"] });
          }}
        />
      )}
      <Dialog
        open={editor !== null}
        onOpenChange={(open) => {
          if (!open && !pending) setEditor(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <div className="min-w-0 space-y-1">
              <DialogTitle>
                {editor === "novo" ? "Criar perfil" : "Editar perfil"}
              </DialogTitle>
              <DialogDescription>
                Informe o nome e a descrição do perfil.
              </DialogDescription>
            </div>
          </DialogHeader>
          <form
            key={typeof editor === "object" ? editor?.id : editor}
            onSubmit={save}
            className="min-h-0 space-y-5 overflow-y-auto p-5 sm:p-7"
          >
            <label className="block text-sm font-medium">
              Nome
              <input
                className={`${input} h-11 border-border-strong`}
                name="nome"
                required
                maxLength={100}
                defaultValue={editor && editor !== "novo" ? editor.nome : ""}
              />
            </label>
            <label className="block text-sm font-medium">
              Descrição
              <textarea
                className={`${input} min-h-28 border-border-strong`}
                name="descricao"
                maxLength={500}
                rows={3}
                defaultValue={
                  editor && editor !== "novo" ? (editor.descricao ?? "") : ""
                }
              />
            </label>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            {existing && !existing.ativo && data.capabilities.alterarStatus && (
              <button
                type="button"
                className={dialogButton}
                disabled={pending}
                onClick={() => void loadPreview(existing)}
              >
                Reativar perfil existente: {existing.nome}
              </button>
            )}
            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-5">
              <button
                type="button"
                className={dialogButton}
                disabled={pending}
                onClick={() => setEditor(null)}
              >
                Cancelar
              </button>
              <button className={primaryButton} disabled={pending}>
                {pending ? "Salvando…" : "Salvar"}
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={target !== null}
        onOpenChange={(open) => {
          if (!open && !pending) {
            setTarget(null);
            setPreview(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <div className="min-w-0 space-y-1">
              <DialogTitle className="break-words">
                {target?.ativo ? "Inativar" : "Reativar"} perfil {target?.nome}
              </DialogTitle>
              <DialogDescription>
                Confira o impacto no acesso dos usuários antes de confirmar.
              </DialogDescription>
            </div>
          </DialogHeader>
          <div className="min-h-0 space-y-4 overflow-y-auto p-5 sm:p-7">
            {pending && !preview && (
              <p role="status">Consultando usuários afetados…</p>
            )}
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            {preview && (
              <>
                {preview.usuarios.length > 0 && (
                  <p className="text-sm text-secondary">
                    {preview.usuarios.length} usuários associados.{" "}
                    {
                      preview.usuarios.filter(
                        (user) => user.statusAntes !== user.statusDepois,
                      ).length
                    }{" "}
                    mudarão de status.
                  </p>
                )}
                <ul className="space-y-4 text-sm">
                  {preview.usuarios.map((user) => (
                    <li
                      key={user.id}
                      className="space-y-1 break-words border-b border-border pb-4 last:border-0 last:pb-0"
                    >
                      <strong>{user.email}</strong>
                      <p>
                        {statusLabel[user.statusAntes]} →{" "}
                        {statusLabel[user.statusDepois]}
                      </p>
                      <p className="text-muted">
                        {user.tipoUsuario === "ADMIN"
                          ? "Admin: acesso independente de perfis."
                          : user.statusAntes === "INATIVO"
                            ? "Bloqueio administrativo preservado."
                            : user.temOutroPerfilAtivo
                              ? "Possui outro perfil ativo."
                              : "Não possui outro perfil ativo."}
                      </p>
                    </li>
                  ))}
                </ul>
                {preview.usuarios.length === 0 && (
                  <p className="text-sm text-muted">
                    Não há usuários associados a este perfil.
                  </p>
                )}
              </>
            )}
          </div>
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-3 border-t border-border px-5 py-5 sm:px-7">
            <button
              className={dialogButton}
              disabled={pending}
              onClick={() => {
                setTarget(null);
                setPreview(null);
              }}
            >
              Cancelar
            </button>
            {!preview && !pending && target && (
              <button
                className={dialogButton}
                onClick={() => void loadPreview(target)}
              >
                Consultar impacto novamente
              </button>
            )}
            <button
              className={primaryButton}
              disabled={pending || !preview}
              onClick={() => void confirm()}
            >
              {pending && preview ? "Confirmando…" : "Confirmar alteração"}
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
