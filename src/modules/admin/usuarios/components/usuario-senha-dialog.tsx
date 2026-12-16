"use client";

import { LoadingLabel } from "@/components/ui/loading-indicator";
import { fetchWithAccessContext } from "@/modules/auth/incorporacao/fetch-with-access-context";

import { useId, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { withCorrelationId } from "@/core/http/correlation-message";
import { usuarioQueryKeys } from "../usuarios.queries";

export function UsuarioSenhaDialog({
  id,
  email,
  onClose,
}: {
  id: string;
  email: string;
  onClose: () => void;
}) {
  const client = useQueryClient();
  const fieldId = useId();
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [credential, setCredential] = useState<{
    password: string;
    expiresAt: string;
  } | null>(null);

  function close() {
    if (busy.current) return;
    setCredential(null);
    setConfirmed(false);
    setReason("");
    setError("");
    onClose();
  }
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current || !confirmed || credential) return;
    busy.current = true;
    setPending(true);
    setError("");
    setConfirmed(false);
    try {
      // A direct request keeps the secret out of query/mutation caches and retries.
      const response = await fetchWithAccessContext(
        `/api/administracao/usuarios/${id}/redefinir-senha`,
        {
          method: "POST",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ confirmado: true, motivo: reason }),
        },
      );
      const result = await response.json();
      if (!response.ok) {
        setError(
          withCorrelationId(
            result.mensagem || "Não foi possível redefinir a senha.",
            result.correlationId,
          ),
        );
        return;
      }
      if (
        typeof result.temporaryPassword !== "string" ||
        typeof result.expiresAt !== "string"
      )
        throw new Error("Resposta inválida.");
      setCredential({
        password: result.temporaryPassword,
        expiresAt: result.expiresAt,
      });
      setReason("");
    } catch {
      setError(
        "Não foi possível confirmar a emissão. Uma nova confirmação gera outra senha e invalida a anterior.",
      );
    } finally {
      busy.current = false;
      setPending(false);
      // A lost response may also mean the transaction committed. Refresh metadata only.
      void client.invalidateQueries({ queryKey: usuarioQueryKeys.all });
    }
  }
  const buttonClass =
    "min-h-11 cursor-pointer rounded-xl border border-border-strong px-4 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-50";
  return (
    <>
      <Dialog
        open
        onOpenChange={(value) => {
          if (!value) close();
        }}
        disablePointerDismissal={pending}
      >
        <DialogContent>
          <DialogHeader>
            <div>
              <DialogTitle>
                {credential ? "Senha temporária gerada" : "Redefinir senha"}
              </DialogTitle>
              <DialogDescription>
                {credential
                  ? "Copie agora e repasse fora do sistema. A senha não será mostrada novamente nem enviada por e-mail."
                  : `Redefina o acesso de ${email}.`}
              </DialogDescription>
            </div>
          </DialogHeader>
          {credential ? (
            <div className="space-y-4 overflow-y-auto p-5 sm:p-7">
              <p className="text-sm text-secondary">
                Válida até{" "}
                {new Date(credential.expiresAt).toLocaleString("pt-BR")}. O
                usuário precisa criar uma senha definitiva antes de acessar o
                ERP.
              </p>
              <code className="block select-all break-all rounded-xl border border-border bg-surface-muted p-4 text-lg font-semibold">
                {credential.password}
              </code>
              <button type="button" onClick={close} className={buttonClass}>
                Fechar
              </button>
            </div>
          ) : (
            <form
              onSubmit={submit}
              className="space-y-4 overflow-y-auto p-5 sm:p-7"
              aria-busy={pending}
            >
              <p id={`${fieldId}-effects`} className="text-sm text-secondary">
                A senha temporária anterior será invalidada, as sessões do ERP
                serão encerradas e a troca de senha será obrigatória. Os perfis
                e o status do usuário serão preservados.
              </p>
              <div className="space-y-2">
                <label
                  htmlFor={`${fieldId}-reason`}
                  className="block text-sm font-medium"
                >
                  Motivo (opcional)
                </label>
                <textarea
                  id={`${fieldId}-reason`}
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  maxLength={500}
                  disabled={pending}
                  className="min-h-24 w-full rounded-xl border border-border-strong bg-surface p-3 text-sm"
                />
              </div>
              <div className="flex items-start gap-2 text-sm">
                <input
                  id={`${fieldId}-confirm`}
                  type="checkbox"
                  checked={confirmed}
                  onChange={(event) => setConfirmed(event.target.checked)}
                  disabled={pending}
                  required
                  aria-describedby={`${fieldId}-effects`}
                  className="mt-1 size-5"
                />
                <label htmlFor={`${fieldId}-confirm`}>
                  Confirmo a redefinição e o encerramento das sessões.
                </label>
              </div>
              {error ? (
                <p role="alert" className="text-sm text-danger-foreground">
                  {error}
                </p>
              ) : null}
              <div className="flex flex-wrap justify-end gap-3 border-t border-border pt-4">
                <button
                  type="button"
                  onClick={close}
                  disabled={pending}
                  className={buttonClass}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={pending || !confirmed}
                  className={buttonClass}
                >
                  {pending ? <LoadingLabel>Gerando...</LoadingLabel> : "Confirmar redefinição"}
                </button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
