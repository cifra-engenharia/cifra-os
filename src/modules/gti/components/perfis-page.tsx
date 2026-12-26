"use client";

import {
  LoadingIndicator,
  LoadingLabel,
  LoadingOrbit,
} from "@/components/ui/loading-indicator";
import { fetchWithAccessContext } from "@/modules/auth/incorporacao/fetch-with-access-context";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  IconChevronLeft,
  IconChevronRight,
  IconPlus,
  IconApps,
  IconBan,
  IconCircleCheck,
  IconEdit,
  IconShieldLock,
  IconRefresh,
  IconSearch,
  IconShield,
} from "@tabler/icons-react";
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { PageContainer } from "@/core/layout/page-container";
import {
  QueryPageError,
  QueryPageLoading,
} from "@/core/query/query-page-state";
import { withCorrelationId } from "@/core/http/correlation-message";
import { TableRowActions } from "@/components/ui/table-row-actions";
import { Badge } from "@/components/ui/badge";
import { Button, buttonClassName } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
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
  const response = await fetchWithAccessContext(`/api/gti/perfis${path}`, {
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
  const dialogTrigger = useRef<HTMLButtonElement>(null);
  const editFeedback = useRef<HTMLParagraphElement>(null);
  const statusFeedback = useRef<HTMLParagraphElement>(null);
  const statusTitle = useRef<HTMLHeadingElement>(null);
  const resultsHeading = useRef<HTMLHeadingElement>(null);
  const query = useQuery({
    queryKey: ["admin-perfis", filters],
    placeholderData: keepPreviousData,
    queryFn: () =>
      api<Data>(
        `?${new URLSearchParams({ ...filters, pagina: String(filters.pagina) })}`,
      ),
  });
  useEffect(() => {
    if (error && editor) editFeedback.current?.focus();
    if (target && (error || preview)) statusFeedback.current?.focus();
  }, [error, editor, preview, target]);

  function changePage(pagina: number) {
    setFilters((current) => ({ ...current, pagina }));
    resultsHeading.current?.focus();
  }

  function startEdit(value: Perfil | "novo") {
    setError("");
    setExisting(null);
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
      toast.success("Perfil salvo.");
      await client.invalidateQueries({ queryKey: ["admin-perfis"] });
      setEditor(null);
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
      toast.success("Status do perfil atualizado.");
      await client.invalidateQueries({ queryKey: ["admin-perfis"] });
      setTarget(null);
      setPreview(null);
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
  const { capabilities } = data;
  function renderActions(perfil: Perfil) {
    const status = perfil.ativo ? "Inativar" : "Reativar";
    return (
      <TableRowActions
        name={perfil.nome}
        primary={
          podeConsultarAcessos && (
            <Link
              className={buttonClassName(
                "ghost",
                "min-h-9! px-2.5! rounded-lg! text-xs! text-secondary pointer-coarse:min-h-11!",
              )}
              href={`/gti/perfis-permissoes/${perfil.id}/portais?origem=perfis`}
              prefetch={false}
              aria-label={`Portais do perfil ${perfil.nome}`}
            >
              <IconApps size={17} aria-hidden /> Portais
            </Link>
          )
        }
        actions={[
          capabilities.gerenciarPermissoes && {
            label: "Permissões",
            accessibleLabel: "Permissões de " + perfil.nome,
            icon: IconShieldLock,
            onSelect: (trigger) => {
              dialogTrigger.current = trigger;
              setPermissionsEditor(perfil);
            },
          },
          capabilities.gerenciar && {
            label: "Editar",
            accessibleLabel: "Editar " + perfil.nome,
            icon: IconEdit,
            onSelect: (trigger) => {
              dialogTrigger.current = trigger;
              startEdit(perfil);
            },
          },
          capabilities.alterarStatus && {
            label: status,
            accessibleLabel: status + " " + perfil.nome,
            icon: perfil.ativo ? IconBan : IconCircleCheck,
            danger: perfil.ativo,
            disabled: pending,
            onSelect: (trigger) => {
              dialogTrigger.current = trigger;
              void loadPreview(perfil);
            },
          },
        ]}
      />
    );
  }

  return (
    <PageContainer>
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Perfis e Permissões
          </h1>
          <p className="mt-1 text-sm text-muted">
            Gerencie o cadastro, a disponibilidade e as permissões dos perfis de
            acesso.
          </p>
        </div>
        {capabilities.gerenciar && (
          <Button
            className="self-start sm:self-end"
            onClick={(event) => {
              dialogTrigger.current = event.currentTarget;
              startEdit("novo");
            }}
          >
            <IconPlus aria-hidden="true" size={18} />
            Criar perfil
          </Button>
        )}
      </header>

      <form
        className="grid gap-3 rounded-2xl border border-border bg-surface p-4 sm:grid-cols-[minmax(0,1fr)_minmax(10rem,12rem)_auto]"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          setFilters({
            busca: String(form.get("busca") ?? "").trim(),
            status: String(form.get("status") ?? "TODOS"),
            pagina: 1,
          });
        }}
      >
        <label className="relative min-w-0">
          <span className="sr-only">Buscar por nome</span>
          <IconSearch
            aria-hidden="true"
            size={18}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
          />
          <Input
            type="search"
            className="pl-10 sm:text-sm"
            name="busca"
            maxLength={100}
            defaultValue={filters.busca}
            placeholder="Buscar por nome"
          />
        </label>
        <Select name="status" defaultValue={filters.status}>
          <SelectTrigger aria-label="Filtrar por status" className="min-h-12">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="TODOS">Todos os status</SelectItem>
            <SelectItem value="ATIVO">Ativos</SelectItem>
            <SelectItem value="INATIVO">Inativos</SelectItem>
          </SelectContent>
        </Select>
        <Button type="submit" variant="outline">
          Filtrar
        </Button>
      </form>

      <section
        aria-busy={query.isFetching}
        className="overflow-hidden rounded-2xl border border-border bg-surface @container"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
          <div className="flex items-center gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent-foreground">
              <IconShield aria-hidden="true" size={19} />
            </span>
            <h2
              ref={resultsHeading}
              tabIndex={-1}
              className="rounded-sm text-sm font-semibold text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              Perfis cadastrados
            </h2>
          </div>
          <Button
            variant="outline"
            disabled={query.isFetching}
            aria-busy={query.isFetching}
            onClick={() => void query.refetch()}
          >
            {query.isFetching ? (
              <LoadingOrbit compact />
            ) : (
              <IconRefresh aria-hidden="true" size={17} />
            )}
            Atualizar
          </Button>
        </div>

        {data.items.length === 0 ? (
          <div className="grid min-h-64 place-items-center px-6 text-center">
            <div>
              <IconShield
                aria-hidden="true"
                size={30}
                className="mx-auto text-muted"
              />
              <h3 className="mt-3 font-semibold text-foreground">
                Nenhum perfil encontrado
              </h3>
              <p className="mt-1 text-sm text-muted">
                {data.capabilities.gerenciar
                  ? "Ajuste os filtros ou crie um perfil."
                  : "Ajuste os filtros para buscar novamente."}
              </p>
            </div>
          </div>
        ) : (
          <>
            <div className="hidden overflow-x-auto @min-[44rem]:block">
              <table className="w-full text-left text-sm">
                <caption className="sr-only">Perfis cadastrados</caption>
                <thead className="bg-surface-muted text-xs text-muted">
                  <tr>
                    <th scope="col" className="px-5 py-3 font-semibold">
                      Nome e descrição
                    </th>
                    <th scope="col" className="px-5 py-3 font-semibold">
                      Status
                    </th>
                    <th scope="col" className="px-5 py-3 font-semibold">
                      Atualização
                    </th>
                    <th
                      scope="col"
                      className="px-5 py-3 text-right font-semibold"
                    >
                      Ações
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {data.items.map((perfil) => (
                    <tr
                      key={perfil.id}
                      className="has-[[aria-haspopup=menu][aria-expanded=true]]:bg-surface-muted"
                    >
                      <th
                        scope="row"
                        className="max-w-md px-5 py-4 text-left font-semibold [overflow-wrap:anywhere]"
                      >
                        {perfil.nome}
                        <p className="mt-1 whitespace-pre-wrap font-normal text-muted">
                          {perfil.descricao || "Sem descrição"}
                        </p>
                      </th>
                      <td className="px-5 py-4">
                        <PerfilStatus ativo={perfil.ativo} />
                      </td>
                      <td className="px-5 py-4">
                        <PerfilAtualizacao perfil={perfil} />
                      </td>
                      <td className="px-5 py-4">{renderActions(perfil)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="divide-y divide-border @min-[44rem]:hidden">
              {data.items.map((perfil) => (
                <article
                  key={perfil.id}
                  className="space-y-3 px-4 py-4 sm:px-5 has-[[aria-haspopup=menu][aria-expanded=true]]:bg-surface-muted"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 [overflow-wrap:anywhere]">
                      <h3 className="font-semibold text-foreground">
                        {perfil.nome}
                      </h3>
                      <p className="mt-1 whitespace-pre-wrap text-sm text-muted">
                        {perfil.descricao || "Sem descrição"}
                      </p>
                    </div>
                    <PerfilStatus ativo={perfil.ativo} />
                  </div>
                  <PerfilAtualizacao perfil={perfil} />
                  {renderActions(perfil)}
                </article>
              ))}
            </div>
          </>
        )}

        <nav
          aria-label="Paginação dos perfis"
          className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3 sm:px-5"
        >
          <p role="status" className="text-sm text-muted">
            {data.total} {data.total === 1 ? "perfil" : "perfis"} · Página{" "}
            {data.pagina} de {data.totalPages}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              disabled={data.pagina <= 1 || query.isFetching}
              onClick={() => changePage(data.pagina - 1)}
            >
              <IconChevronLeft aria-hidden="true" size={16} />
              Anterior
            </Button>
            <Button
              variant="outline"
              disabled={data.pagina >= data.totalPages || query.isFetching}
              onClick={() => changePage(data.pagina + 1)}
            >
              Próxima
              <IconChevronRight aria-hidden="true" size={16} />
            </Button>
          </div>
        </nav>
      </section>

      {permissionsEditor && (
        <PermissoesEditor
          key={permissionsEditor.id}
          perfil={permissionsEditor}
          request={api}
          finalFocus={dialogTrigger}
          onClose={() => setPermissionsEditor(null)}
          onSaved={() => {
            setPermissionsEditor(null);
            toast.success("Permissões do perfil atualizadas.");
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
        <DialogContent
          finalFocus={() =>
            target
              ? false
              : dialogTrigger.current?.isConnected
                ? dialogTrigger.current
                : resultsHeading.current
          }
        >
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
              <Input
                className="mt-1 sm:text-sm"
                name="nome"
                required
                maxLength={100}
                defaultValue={editor && editor !== "novo" ? editor.nome : ""}
              />
            </label>
            <label className="block text-sm font-medium">
              Descrição
              <Textarea
                className="mt-1 min-h-28 sm:text-sm"
                name="descricao"
                maxLength={500}
                rows={3}
                defaultValue={
                  editor && editor !== "novo" ? (editor.descricao ?? "") : ""
                }
              />
            </label>
            {error && (
              <p
                ref={editFeedback}
                tabIndex={-1}
                role="alert"
                className="text-sm text-danger-foreground"
              >
                {error}
              </p>
            )}
            {existing && !existing.ativo && data.capabilities.alterarStatus && (
              <Button
                variant="outline"
                disabled={pending}
                onClick={() => void loadPreview(existing)}
              >
                Reativar perfil existente: {existing.nome}
              </Button>
            )}
            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-5">
              <Button
                variant="outline"
                disabled={pending}
                onClick={() => setEditor(null)}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={pending}>
                {pending ? <LoadingLabel>Salvando…</LoadingLabel> : "Salvar"}
              </Button>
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
        <DialogContent
          initialFocus={statusTitle}
          finalFocus={() =>
            dialogTrigger.current?.isConnected
              ? dialogTrigger.current
              : resultsHeading.current
          }
        >
          <DialogHeader>
            <div className="min-w-0 space-y-1">
              <DialogTitle
                ref={statusTitle}
                tabIndex={-1}
                className="break-words"
              >
                {target?.ativo ? "Inativar" : "Reativar"} perfil {target?.nome}
              </DialogTitle>
              <DialogDescription>
                Confira o impacto no acesso dos usuários antes de confirmar.
              </DialogDescription>
            </div>
          </DialogHeader>
          <div className="min-h-0 space-y-4 overflow-y-auto p-5 sm:p-7">
            {pending && !preview && (
              <LoadingIndicator label="Consultando usuários afetados…" />
            )}
            {error && (
              <p
                ref={statusFeedback}
                tabIndex={-1}
                role="alert"
                className="text-sm text-danger-foreground"
              >
                {error}
              </p>
            )}
            {preview && (
              <>
                <p
                  ref={statusFeedback}
                  tabIndex={-1}
                  className="text-sm text-secondary"
                >
                  {preview.usuarios.length > 0 ? (
                    <>
                      {preview.usuarios.length} usuários associados.{" "}
                      {
                        preview.usuarios.filter(
                          (user) => user.statusAntes !== user.statusDepois,
                        ).length
                      }{" "}
                      mudarão de status.
                    </>
                  ) : (
                    "Não há usuários associados a este perfil."
                  )}
                </p>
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
              </>
            )}
          </div>
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-3 border-t border-border px-5 py-5 sm:px-7">
            <Button
              variant="outline"
              disabled={pending}
              onClick={() => {
                setTarget(null);
                setPreview(null);
              }}
            >
              Cancelar
            </Button>
            {!preview && !pending && target && (
              <Button
                variant="outline"
                onClick={() => void loadPreview(target)}
              >
                Consultar impacto novamente
              </Button>
            )}
            <Button
              disabled={pending || !preview}
              onClick={() => void confirm()}
            >
              {pending && preview ? (
                <LoadingLabel>Confirmando…</LoadingLabel>
              ) : (
                "Confirmar alteração"
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}

function PerfilStatus({ ativo }: { ativo: boolean }) {
  return (
    <Badge variant={ativo ? "success" : "neutral"} className="shrink-0">
      {ativo ? "Ativo" : "Inativo"}
    </Badge>
  );
}

function PerfilAtualizacao({ perfil }: { perfil: Perfil }) {
  return (
    <div className="flex flex-wrap items-center gap-x-2 text-sm text-muted @min-[44rem]:block">
      <time dateTime={perfil.updatedAt}>
        <span className="@min-[44rem]:sr-only">Atualizado em </span>
        {new Date(perfil.updatedAt).toLocaleDateString("pt-BR")}
      </time>
      <p className="text-xs">Versão {perfil.versao}</p>
    </div>
  );
}
