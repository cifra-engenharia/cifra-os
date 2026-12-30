"use client";

import { IconCircleCheck, IconAlertTriangle } from "@tabler/icons-react";
import { ImpactoPerfis, type Preview } from "./impacto-perfis";
import { LoadingIndicator } from "@/components/ui/loading-indicator";
import { fetchWithAccessContext } from "@/modules/auth/incorporacao/fetch-with-access-context";
import { useEffect, useRef, useState, type RefObject } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { withCorrelationId } from "@/core/http/correlation-message";
import { usuarioQueryKeys } from "@/modules/admin/usuarios/usuarios.queries";
import type { UsuarioPerfisService } from "@/modules/admin/usuarios/usuario-perfis.service";

type Data = Awaited<ReturnType<UsuarioPerfisService["read"]>>;

type RequestFn = (
  path: string,
  method?: string,
  body?: unknown,
) => Promise<unknown>;
type OrigemAtribuicoes = "administracao" | "gti";
const statuses = {
  ATIVO: "Ativo",
  INATIVO: "Inativo",
  AGUARDANDO_ACESSO: "Aguardando acesso",
};
async function request(path: string, method = "GET", body?: unknown) {
  const response = await fetchWithAccessContext(`/api/gti/usuarios${path}`, {
    method,
    credentials: "same-origin",
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const result = await response.json();
  if (!response.ok)
    throw new Error(
      withCorrelationId(
        result.mensagem || "Não foi possível atualizar os perfis.",
        result.correlationId,
      ),
    );
  return result;
}
export function AtribuicoesUsuario({
  id,
  origem,
  filtros,
}: {
  id: string;
  origem: OrigemAtribuicoes;
  filtros: string;
}) {
  const router = useRouter();
  return (
    <UsuarioPerfisDialog
      id={id}
      onClose={() =>
        router.replace(`/${origem}/usuarios${filtros ? "?" + filtros : ""}`)
      }
    />
  );
}

export function useUsuarioPerfisAction(id: string) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  return {
    onSelect(button: HTMLButtonElement) {
      trigger.current = button;
      setOpen(true);
    },
    content: open && (
      <UsuarioPerfisDialog
        id={id}
        finalFocus={trigger}
        onClose={() => setOpen(false)}
      />
    ),
  };
}

function UsuarioPerfisDialog({
  id,
  onClose,
  finalFocus,
}: {
  id: string;
  onClose: () => void;
  finalFocus?: RefObject<HTMLButtonElement | null>;
}) {
  const client = useQueryClient();
  const router = useRouter();
  return (
    <UsuarioPerfisEditor
      id={id}
      request={request}
      finalFocus={finalFocus}
      onClose={onClose}
      onSaved={() => {
        toast.success("Perfis do usuário atualizados.");
        void client.invalidateQueries({ queryKey: usuarioQueryKeys.all });
        onClose();
        router.refresh();
      }}
    />
  );
}
export function UsuarioPerfisEditor({
  id,
  request,
  onClose,
  onSaved,
  finalFocus,
}: {
  id: string;
  request: RequestFn;
  onClose: () => void;
  onSaved: () => void;
  finalFocus?: RefObject<HTMLButtonElement | null>;
}) {
  const [data, setData] = useState<Data | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [pending, setPending] = useState(true);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const title = useRef<HTMLHeadingElement>(null);
  const feedback = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    let active = true;
    request(`/${id}/perfis`)
      .then((result) => {
        if (!active) return;
        const loaded = result as Data;
        setData(loaded);
        setSelected(loaded.usuario.perfilIds);
      })
      .catch((err: unknown) => {
        if (active)
          setError(
            err instanceof Error
              ? err.message
              : "Não foi possível carregar os perfis.",
          );
      })
      .finally(() => {
        if (active) setPending(false);
      });
    return () => {
      active = false;
    };
  }, [id, request, reload]);
  useEffect(() => {
    if (preview || error) feedback.current?.focus();
  }, [preview, error]);
  async function submit() {
    if (!data || pending) return;
    setPending(true);
    setError("");
    try {
      if (preview) {
        await request(`/${id}/perfis`, "PATCH", {
          versao: preview.usuario.versao,
          perfilIds: preview.perfilIds,
          confirmado: true,
          impacto: preview.impacto,
        });
        onSaved();
      } else
        setPreview(
          (await request(`/${id}/perfis/impacto`, "POST", {
            versao: data.usuario.versao,
            perfilIds: selected,
          })) as Preview,
        );
    } catch (err) {
      setPreview(null);
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível atualizar os perfis.",
      );
    } finally {
      setPending(false);
    }
  }
  const adicionar = preview && !preview.removidos.length;
  const remover = preview && !preview.adicionados.length;
  const unico =
    preview && preview.adicionados.length + preview.removidos.length === 1;
  const semAcesso =
    preview?.usuario.status === "ATIVO" &&
    preview.statusDepois === "AGUARDANDO_ACESSO";
  const changed =
    data &&
    (selected.length !== data.usuario.perfilIds.length ||
      selected.some((id) => !data.usuario.perfilIds.includes(id)));
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) onClose();
      }}
    >
      <DialogContent
        className={preview ? "md:max-w-[814px]" : undefined}
        initialFocus={title}
        finalFocus={finalFocus}
      >
        <DialogHeader
          className={
            preview ? "flex-col gap-2! md:flex-row md:items-center" : undefined
          }
        >
          <div className="min-w-0 space-y-1 [overflow-wrap:anywhere]">
            <DialogTitle ref={title} tabIndex={-1}>
              {unico
                ? adicionar
                  ? "Adicionar perfil " + preview.adicionados[0]
                  : "Remover perfil " + preview.removidos[0]
                : preview
                  ? "Revisar alterações de perfis"
                  : "Gerenciar perfis"}
            </DialogTitle>
            <DialogDescription>
              {data?.usuario.email ?? "Carregando usuário…"}
              {!preview && " — Selecione os perfis associados ao usuário."}
            </DialogDescription>
          </div>
          {preview && (
            <p
              ref={feedback}
              tabIndex={-1}
              className={
                preview.statusDepois === "ATIVO"
                  ? "flex shrink-0 items-center gap-2 text-sm text-success-foreground"
                  : "shrink-0 text-sm text-secondary"
              }
            >
              {preview.statusDepois === "ATIVO" ? (
                <>
                  <IconCircleCheck aria-hidden size={18} />
                  {preview.usuario.status === "ATIVO"
                    ? "A conta continuará ativa"
                    : "A conta ficará ativa"}
                </>
              ) : (
                "Status após salvar: " + statuses[preview.statusDepois]
              )}
            </p>
          )}
        </DialogHeader>
        <form
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <div
            className={
              preview
                ? "min-h-0 overflow-y-auto"
                : "min-h-0 space-y-4 overflow-y-auto p-5 sm:p-7"
            }
          >
            {error && (
              <p
                ref={feedback}
                tabIndex={-1}
                role="alert"
                className="text-sm text-danger-foreground"
              >
                {error}
              </p>
            )}
            <div
              className={
                preview
                  ? "space-y-3 px-5 pt-4 empty:hidden sm:px-7"
                  : "space-y-4 empty:hidden"
              }
            >
              {pending && (
                <LoadingIndicator
                  label={data ? "Processando alteração…" : "Carregando perfis…"}
                />
              )}
              {data?.usuario.tipoUsuario === "ADMIN" && (
                <p className="text-sm text-muted">
                  Admin mantém acesso independente de perfis. Esta ação não
                  altera o tipo do usuário.
                </p>
              )}
              {data?.usuario.status === "INATIVO" && (
                <p className="text-sm text-muted">
                  Não é permitido adicionar perfis a um usuário inativo. Remover
                  associações não reativa a conta.
                </p>
              )}
              {semAcesso && (
                <p
                  role="alert"
                  className="flex items-start gap-2 rounded-xl bg-danger-soft p-3 text-sm font-semibold text-danger-foreground"
                >
                  <IconAlertTriangle
                    aria-hidden
                    size={20}
                    className="shrink-0"
                  />
                  O usuário ficará sem acesso ao ERP após remover o último
                  perfil ativo.
                </p>
              )}
            </div>
            {!preview && data && (
              <fieldset disabled={pending} className="space-y-1">
                <legend className="mb-2 font-semibold">
                  Perfis do usuário
                </legend>
                {data.catalogo.length === 0 && (
                  <p className="text-sm text-muted">
                    Nenhum perfil cadastrado. Cadastre um perfil na área de
                    perfis e permissões.
                  </p>
                )}
                {data.catalogo.map((perfil) => {
                  const disabled =
                    pending ||
                    (data.usuario.status === "INATIVO" &&
                      !data.usuario.perfilIds.includes(perfil.id));
                  const checkboxId = `atribuicao-${perfil.id}`;
                  return (
                    <div
                      key={perfil.id}
                      className="flex items-start gap-3 text-sm"
                    >
                      <Checkbox
                        id={checkboxId}
                        aria-labelledby={`${checkboxId}-label`}
                        name="perfilIds"
                        value={perfil.id}
                        checked={selected.includes(perfil.id)}
                        disabled={disabled}
                        className="mt-2"
                        onCheckedChange={(checked) =>
                          setSelected((current) =>
                            checked
                              ? [...new Set([...current, perfil.id])]
                              : current.filter((id) => id !== perfil.id),
                          )
                        }
                      />
                      <label
                        id={`${checkboxId}-label`}
                        htmlFor={checkboxId}
                        className={`flex min-h-12 min-w-0 flex-1 flex-wrap items-start gap-x-2 py-2 ${disabled ? "cursor-not-allowed" : "cursor-pointer"}`}
                      >
                        <span className="min-w-0 [overflow-wrap:anywhere]">
                          {perfil.nome}
                        </span>
                        {!perfil.ativo && (
                          <>
                            <Badge>Inativo</Badge>
                            <span className="basis-full text-xs text-muted">
                              Não concede acesso
                            </span>
                          </>
                        )}
                      </label>
                    </div>
                  );
                })}
              </fieldset>
            )}
            {preview && <ImpactoPerfis preview={preview} />}
          </div>
          <div className="flex shrink-0 flex-wrap justify-between gap-3 border-t border-border p-5 sm:justify-end sm:px-7">
            <Button
              variant={preview ? "ghost" : "outline"}
              className={preview ? "sm:mr-auto" : undefined}
              disabled={pending}
              onClick={onClose}
            >
              Cancelar
            </Button>
            {preview && (
              <Button
                variant="outline"
                disabled={pending}
                onClick={() => {
                  setPreview(null);
                  title.current?.focus();
                }}
              >
                Voltar à seleção
              </Button>
            )}
            {error && (
              <Button
                variant="outline"
                disabled={pending}
                onClick={() => {
                  setData(null);
                  setPreview(null);
                  setError("");
                  setPending(true);
                  setReload((n) => n + 1);
                }}
              >
                Recarregar perfis
              </Button>
            )}
            <Button
              type="submit"
              className={preview ? "w-full sm:w-auto" : undefined}
              disabled={pending || !changed}
            >
              {!preview
                ? "Conferir alteração"
                : adicionar
                  ? "Confirmar adição"
                  : remover
                    ? "Confirmar remoção"
                    : "Confirmar alteração"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
