"use client";

import { LoadingIndicator } from "@/components/ui/loading-indicator";
import { fetchWithAccessContext } from "@/modules/auth/incorporacao/fetch-with-access-context";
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
import type { UsuarioStatusService } from "../usuario-status.service";

type Preview = Awaited<ReturnType<UsuarioStatusService["read"]>>;
type RequestFn = (
  path: string,
  method?: string,
  body?: unknown,
) => Promise<unknown>;
const button =
  "min-h-11 cursor-pointer rounded-xl border border-border px-5 py-2 text-sm font-semibold hover:bg-surface-alt focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-focus/35 disabled:cursor-not-allowed disabled:opacity-50";
async function request(path: string, method = "GET", body?: unknown) {
  const response = await fetchWithAccessContext(`/api/administracao/usuarios${path}`, {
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
        result.mensagem || "Não foi possível alterar o status.",
        result.correlationId,
      ),
    );
  return result;
}
export function UsuarioStatusAction({ id }: { id: string }) {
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
        className="inline-flex min-h-11 cursor-pointer items-center rounded-lg px-2.5 text-xs font-semibold text-secondary hover:bg-surface-strong focus-visible:outline-2 focus-visible:outline-focus"
      >
        Alterar status
      </button>
      {saved && (
        <span role="status" className="sr-only">
          Status atualizado.
        </span>
      )}
      {open && (
        <UsuarioStatusDialog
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
export function UsuarioStatusDialog({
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
  const [data, setData] = useState<Preview | null>(null);
  const [motivo, setMotivo] = useState("");
  const [revoke, setRevoke] = useState(false);
  const [pending, setPending] = useState(true);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const feedback = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    let active = true;
    request(`/${id}/status`)
      .then((result) => {
        if (active) setData(result as Preview);
      })
      .catch((err: unknown) => {
        if (active)
          setError(
            err instanceof Error
              ? err.message
              : "Não foi possível carregar o usuário.",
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
    if (error) feedback.current?.focus();
  }, [error]);
  async function submit() {
    if (!data || pending) return;
    setPending(true);
    setError("");
    try {
      await request(`/${id}/status`, "PATCH", {
        versao: data.usuario.versao,
        acao: data.acao,
        impacto: data.impacto,
        confirmado: true,
        ...(data.acao === "INATIVAR" ? { motivo, revogarSessoes: revoke } : {}),
      });
      onSaved();
    } catch (err) {
      setData(null);
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível alterar o status.",
      );
    } finally {
      setPending(false);
    }
  }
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
            <DialogTitle>Alterar status</DialogTitle>
            <DialogDescription className="break-words">
              {data?.usuario.email ?? "Confira o usuário antes de confirmar."}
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
            {pending && (
              <LoadingIndicator label={data ? "Salvando alteração…" : "Carregando usuário…"} />
            )}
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
            {data && (
              <>
                <p className="text-sm">
                  {data.acao === "INATIVAR"
                    ? "O usuário ficará bloqueado no ERP enquanto estiver inativo, independentemente da opção de encerrar sessões."
                    : data.statusDepois === "ATIVO"
                      ? "O usuário voltará a ficar ativo porque possui perfil ativo."
                      : "O usuário ficará aguardando acesso porque não possui perfil ativo."}
                </p>
                {data.acao === "INATIVAR" && (
                  <fieldset disabled={pending} className="space-y-4">
                    <label className="block space-y-2 text-sm">
                      <span>Motivo (opcional)</span>
                      <textarea
                        value={motivo}
                        onChange={(event) => setMotivo(event.target.value)}
                        maxLength={500}
                        rows={3}
                        className="w-full rounded-xl border border-border-strong bg-surface p-3 outline-none focus:border-focus focus:ring-4 focus:ring-focus/25"
                      />
                    </label>
                    <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
                      <input
                        type="checkbox"
                        checked={revoke}
                        onChange={(event) => setRevoke(event.target.checked)}
                        className="size-4 accent-accent focus-visible:outline-2 focus-visible:outline-focus"
                      />
                      Encerrar sessões do ERP
                    </label>
                    <p className="text-sm text-muted">
                      Ao escolher esta opção, os acessos existentes serão
                      encerrados. Após reativar, será necessário fazer novo
                      login.
                    </p>
                  </fieldset>
                )}
              </>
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
            {error && (
              <button
                type="button"
                className={button}
                disabled={pending}
                onClick={() => {
                  setData(null);
                  setError("");
                  setPending(true);
                  setReload((n) => n + 1);
                }}
              >
                Recarregar usuário
              </button>
            )}
            {data && (
              <button
                type="submit"
                disabled={pending}
                className={`${button} ${data.acao === "INATIVAR" ? "bg-danger-soft text-danger-foreground" : "bg-accent text-accent-contrast"} hover:opacity-90`}
              >
                {data.acao === "INATIVAR"
                  ? "Confirmar inativação"
                  : "Confirmar reativação"}
              </button>
            )}
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
