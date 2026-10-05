"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { withCorrelationId } from "@/core/http/correlation-message";
import { usuarioQueryKeys } from "../usuarios.queries";
import type { UsuarioPerfisService } from "../usuario-perfis.service";

type Data = Awaited<ReturnType<UsuarioPerfisService["read"]>>;
type Preview = Awaited<ReturnType<UsuarioPerfisService["preview"]>>;
type RequestFn = (
  path: string,
  method?: string,
  body?: unknown,
) => Promise<unknown>;
const button =
  "min-h-11 cursor-pointer rounded-xl border border-border px-5 py-2 text-sm font-semibold hover:bg-surface-alt focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-focus/35 disabled:cursor-not-allowed disabled:opacity-50";
const statuses = {
  ATIVO: "Ativo",
  INATIVO: "Inativo",
  AGUARDANDO_ACESSO: "Aguardando acesso",
};
async function request(path: string, method = "GET", body?: unknown) {
  const response = await fetch(`/api/administracao/usuarios${path}`, {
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
export function UsuarioPerfisAction({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const client = useQueryClient();
  const router = useRouter();
  function close() {
    setOpen(false);
    trigger.current?.focus();
  }
  return (
    <>
      <button
        ref={trigger}
        type="button"
        onClick={() => {
          setSaved(false);
          setOpen(true);
        }}
        className="inline-flex min-h-8 cursor-pointer items-center rounded-lg px-2.5 text-xs font-semibold text-secondary hover:bg-surface-strong focus-visible:outline-2 focus-visible:outline-focus"
      >
        Gerenciar perfis
      </button>
      {saved && (
        <span role="status" className="sr-only">
          Perfis atualizados.
        </span>
      )}
      {open && (
        <UsuarioPerfisEditor
          id={id}
          request={request}
          onClose={close}
          onSaved={() => {
            close();
            setSaved(true);
            void client.invalidateQueries({ queryKey: usuarioQueryKeys.all });
            router.refresh();
          }}
        />
      )}
    </>
  );
}
export function UsuarioPerfisEditor({
  id,
  request,
  onClose,
  onSaved,
}: {
  id: string;
  request: RequestFn;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [data, setData] = useState<Data | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [pending, setPending] = useState(true);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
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
      <DialogContent>
        <DialogHeader>
          <div className="min-w-0 space-y-1">
            <DialogTitle>Gerenciar perfis</DialogTitle>
            <DialogDescription className="break-words">
              {data?.usuario.email ?? "Carregando usuário…"} —{" "}
              {preview
                ? "Confira o impacto antes de confirmar."
                : "Selecione os perfis associados ao usuário."}
            </DialogDescription>
          </div>
        </DialogHeader>
        <form
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <div className="min-h-0 space-y-4 overflow-y-auto p-5 sm:p-7">
            {error && (
              <p
                ref={feedback}
                tabIndex={-1}
                role="alert"
                className="text-sm text-destructive"
              >
                {error}
              </p>
            )}
            {pending && (
              <p role="status">
                {data ? "Processando alteração…" : "Carregando perfis…"}
              </p>
            )}
            {data?.usuario.tipoUsuario === "ADMIN" && (
              <p className="text-sm text-muted">
                Admin mantém acesso independente de perfis. Esta ação não altera
                o tipo do usuário.
              </p>
            )}
            {data?.usuario.status === "INATIVO" && (
              <p className="text-sm text-muted">
                Não é permitido adicionar perfis a um usuário inativo. Remover
                associações não reativa a conta.
              </p>
            )}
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
                {data.catalogo.map((p) => (
                  <label
                    key={p.id}
                    className="flex min-h-12 cursor-pointer items-start gap-3 py-2 text-sm"
                  >
                    <input
                      type="checkbox"
                      name="perfilIds"
                      value={p.id}
                      checked={selected.includes(p.id)}
                      disabled={
                        data.usuario.status === "INATIVO" &&
                        !data.usuario.perfilIds.includes(p.id)
                      }
                      className="mt-1 size-4 shrink-0 accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                      onChange={(event) =>
                        setSelected((current) =>
                          event.target.checked
                            ? [...new Set([...current, p.id])]
                            : current.filter((id) => id !== p.id),
                        )
                      }
                    />
                    <span className="min-w-0 break-words">
                      {p.nome}
                      {!p.ativo && (
                        <span className="block text-xs text-muted">
                          Inativo — não concede acesso
                        </span>
                      )}
                    </span>
                  </label>
                ))}
              </fieldset>
            )}
            {preview && (
              <div className="space-y-3 break-words text-sm">
                <p
                  ref={error ? undefined : feedback}
                  tabIndex={-1}
                  className="font-semibold"
                >
                  {preview.usuario.status === "ATIVO" &&
                  preview.statusDepois === "AGUARDANDO_ACESSO"
                    ? "O usuário ficará sem acesso ao ERP após remover o último perfil ativo."
                    : `Status após salvar: ${statuses[preview.statusDepois]}.`}
                </p>
                <p>Adicionar: {preview.adicionados.join(", ") || "Nenhum"}</p>
                <p>Remover: {preview.removidos.join(", ") || "Nenhum"}</p>
                {preview.usuario.tipoUsuario !== "ADMIN" && (
                  <>
                    <p>
                      Permissões concedidas:{" "}
                      {preview.concedidas.join(", ") || "Nenhuma"}
                    </p>
                    <p>
                      Permissões perdidas:{" "}
                      {preview.perdidas.join(", ") || "Nenhuma"}
                    </p>
                  </>
                )}
              </div>
            )}
          </div>
          <div className="flex shrink-0 flex-wrap justify-end gap-3 border-t border-border p-5 sm:px-7">
            <button
              type="button"
              className={button}
              disabled={pending}
              onClick={onClose}
            >
              Cancelar
            </button>
            {preview && (
              <button
                type="button"
                className={button}
                disabled={pending}
                onClick={() => setPreview(null)}
              >
                Voltar à seleção
              </button>
            )}
            {error && (
              <button
                type="button"
                className={button}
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
              </button>
            )}
            <button
              type="submit"
              className={`${button} bg-accent text-accent-contrast hover:opacity-90`}
              disabled={pending || !changed}
            >
              {preview ? "Confirmar alteração" : "Conferir alteração"}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
