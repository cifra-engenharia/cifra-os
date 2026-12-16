"use client";
import { LoadingLabel } from "@/components/ui/loading-indicator";
import { AccessContextField } from "@/modules/auth/incorporacao/incorporacao.client";
import { useId, useRef, useState, useTransition } from "react";
import {
  recoverAdminAction,
  type RecoveryFormState,
} from "../recuperacao-admin.actions";

export function RecuperarAdminForm({
  expectedAdminId,
  requestId,
}: {
  expectedAdminId: string;
  requestId: string;
}) {
  const [state, setState] = useState<RecoveryFormState>({ status: "INICIAL" });
  const [pending, startTransition] = useTransition();
  const submitting = useRef(false);
  const confirmationId = useId(),
    effectsId = useId();
  const completed =
    state.status === "EMITIDA" || state.status === "JA_PROCESSADA";
  return (
    <div className="mt-6 grid max-w-xl gap-6">
      <p id={effectsId} className="text-sm leading-6 text-secondary">
        A recuperação gera uma senha temporária para a conta Admin ativa,
        invalida a anterior, encerra suas sessões na aplicação e exige a troca
        de senha antes do acesso operacional. O Admin recebe avisos no sistema e
        por e-mail, sem a senha. Seus dados e permissões são preservados.
      </p>
      <div aria-live="polite">
        {state.status === "EMITIDA" && (
          <section
            aria-label="Senha temporária emitida"
            className="grid gap-3 rounded-xl border border-border bg-surface p-5"
          >
            <h2 className="font-semibold">Copie a senha temporária agora</h2>
            <p className="text-sm text-secondary">
              Ela aparece somente nesta resposta. Repasse ao Admin fora do
              sistema.
            </p>
            <output className="break-all select-all rounded-lg bg-background p-3 font-mono text-lg">
              {state.password}
            </output>
            <p className="text-sm">
              Válida até {new Date(state.expiresAt).toLocaleString("pt-BR")}. O
              Admin deve entrar pela tela de login e criar uma senha definitiva.
            </p>
          </section>
        )}
        {state.status === "JA_PROCESSADA" && (
          <p>
            Esta solicitação já foi processada. A senha original não pode ser
            recuperada. Para gerar outra, prepare uma nova emissão e confirme
            novamente os efeitos.
          </p>
        )}
      </div>
      {state.status === "ERRO" && (
        <p role="alert" className="text-sm text-danger-foreground">
          {state.error}
        </p>
      )}
      {!completed && (
        <form
          action={(data) => {
            if (submitting.current) return;
            submitting.current = true;
            // Do not send the previous result (which can contain the secret) back to the server.
            startTransition(async () => {
              try {
                setState(await recoverAdminAction(data));
              } catch {
                setState({
                  status: "ERRO",
                  error:
                    "Não foi possível receber a resposta. Repita esta solicitação para conferir o resultado com segurança.",
                });
              } finally {
                submitting.current = false;
              }
            });
          }}
          className="grid gap-4"
          aria-busy={pending}
        >
          <AccessContextField />
          <input type="hidden" name="requestId" value={requestId} />
          <input type="hidden" name="expectedAdminId" value={expectedAdminId} />
          <label
            htmlFor={confirmationId}
            className="flex min-h-12 items-center gap-3 text-sm"
          >
            <input
              id={confirmationId}
              type="checkbox"
              name="confirmed"
              required
              disabled={pending}
              aria-describedby={effectsId}
              className="size-5 shrink-0 accent-accent"
            />
            Confirmo a recuperação do Admin e os efeitos descritos
            (obrigatório).
          </label>
          <button
            type="submit"
            disabled={pending}
            className="min-h-12 rounded-lg border border-border-strong px-4 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-focus disabled:opacity-60"
          >
            {pending ? <LoadingLabel>Gerando…</LoadingLabel> : "Gerar senha temporária"}
          </button>
        </form>
      )}
      <a
        href="/administracao/recuperar-admin"
        className="inline-flex min-h-12 items-center text-sm font-semibold underline focus-visible:outline-2 focus-visible:outline-focus"
      >
        {completed ? "Preparar nova emissão" : "Atualizar a tela"}
      </a>
    </div>
  );
}
