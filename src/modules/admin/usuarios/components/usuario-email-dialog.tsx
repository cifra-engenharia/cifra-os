"use client";

import { LoadingIndicator } from "@/components/ui/loading-indicator";
import { fetchWithAccessContext } from "@/modules/auth/incorporacao/fetch-with-access-context";
import { useEffect, useId, useRef, useState } from "react";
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
import type { UsuarioEmailService } from "../usuario-email.service";

type Preview = Awaited<ReturnType<UsuarioEmailService["read"]>>;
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
        result.mensagem || "Não foi possível alterar o e-mail.",
        result.correlationId,
      ),
    );
  return result;
}
export function UsuarioEmailAction({ id }: { id: string }) {
  const [open, setOpen] = useState(false),
    [saved, setSaved] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const client = useQueryClient(),
    router = useRouter();
  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };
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
        Alterar e-mail
      </button>
      {saved && (
        <span role="status" className="sr-only">
          E-mail atualizado. É necessário entrar novamente com o novo endereço.
        </span>
      )}
      {open && (
        <UsuarioEmailDialog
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
export function UsuarioEmailDialog({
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
  const [email, setEmail] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [operationId, setOperationId] = useState(() => crypto.randomUUID());
  const [pending, setPending] = useState(true),
    [error, setError] = useState("");
  const feedback = useRef<HTMLParagraphElement>(null);
  const emailId = useId();
  useEffect(() => {
    let active = true;
    request(`/${id}/email`)
      .then((result) => {
        if (!active) return;
        const preview = result as Preview;
        setData(preview);
        if (preview.operacao) {
          setEmail(preview.operacao.emailNovo);
          setOperationId(preview.operacao.id);
          setConfirming(true);
          setAttempted(true);
        }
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
  }, [id, request]);
  useEffect(() => {
    if (error) feedback.current?.focus();
  }, [error]);
  async function submit() {
    if (!data || pending) return;
    if (!confirming) {
      setEmail(email.trim().toLowerCase());
      setConfirming(true);
      return;
    }
    setPending(true);
    setAttempted(true);
    setError("");
    try {
      await request(`/${id}/email`, "PATCH", {
        operacaoId: operationId,
        emailAnterior: data.email,
        emailNovo: email,
        versao: data.versao,
        confirmado: true,
      });
      onSaved();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível alterar o e-mail.",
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
            <DialogTitle>Alterar e-mail</DialogTitle>
            <DialogDescription>
              Confira os endereços antes de confirmar a troca.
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
              <LoadingIndicator label={data ? "Alterando e-mail…" : "Carregando usuário…"} />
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
                <div className="space-y-1 text-sm">
                  <p className="text-muted">E-mail atual</p>
                  <p className="break-words font-semibold">{data.email}</p>
                </div>
                {confirming ? (
                  <div className="space-y-1 text-sm">
                    <p className="text-muted">Novo e-mail</p>
                    <p className="break-words font-semibold">{email}</p>
                  </div>
                ) : (
                  <div className="space-y-2 text-sm">
                    <label htmlFor={emailId}>Novo e-mail</label>
                    <input
                      id={emailId}
                      aria-describedby={`${emailId}-hint`}
                      type="email"
                      autoComplete="off"
                      required
                      maxLength={320}
                      pattern="[^@\s]+@cifraengenharia\.com\.br"
                      value={email}
                      disabled={pending}
                      onChange={(e) => setEmail(e.target.value)}
                      className="min-h-11 w-full rounded-xl border border-border-strong bg-surface p-3 outline-none focus:border-focus focus:ring-4 focus:ring-focus/25 user-invalid:border-destructive"
                    />
                    <p id={`${emailId}-hint`} className="text-muted">
                      Use o domínio cifraengenharia.com.br.
                    </p>
                  </div>
                )}
                {confirming && (
                  <p className="text-sm">
                    Os acessos existentes serão encerrados. A pessoa precisará
                    entrar novamente com o novo e-mail. A troca é direta, sem
                    links de confirmação nos endereços.
                  </p>
                )}
                {attempted && error && (
                  <p className="text-sm text-muted">
                    Repita para consultar ou retomar esta mesma operação. Para
                    iniciar outra alteração após uma falha encerrada, feche e
                    abra novamente.
                  </p>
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
              {attempted ? "Fechar" : "Cancelar"}
            </button>
            {confirming && !attempted && (
              <button
                type="button"
                className={button}
                disabled={pending}
                onClick={() => setConfirming(false)}
              >
                Corrigir endereço
              </button>
            )}
            {data && (
              <button
                type="submit"
                disabled={
                  pending ||
                  (!confirming &&
                    (!email || email.trim().toLowerCase() === data.email))
                }
                className={`${button} bg-accent text-accent-contrast hover:opacity-90`}
              >
                {attempted
                  ? "Repetir operação"
                  : confirming
                    ? "Confirmar alteração"
                    : "Conferir alteração"}
              </button>
            )}
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
