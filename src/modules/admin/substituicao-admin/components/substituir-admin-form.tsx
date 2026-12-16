"use client";

import { LoadingLabel } from "@/components/ui/loading-indicator";
import { AccessContextField } from "@/modules/auth/incorporacao/incorporacao.client";
import { useActionState } from "react";
import {
  adminTransferAction,
  type TransferFormState,
} from "../substituicao-admin.actions";
import type { AdminTransferPresentation } from "../substituicao-admin.presentation";

const labels = {
  PREPARADA: "Preparação pendente",
  PRONTA: "Aguardando o sucessor",
  CONFIRMANDO: "Confirmação pendente",
  CANCELANDO: "Cancelamento pendente",
  EXPIRANDO: "Limpeza da candidatura expirada pendente",
  CONCLUIDA: "Substituição concluída",
  CANCELADA: "Cancelada",
  EXPIRADA: "Expirada",
};
const field =
  "h-12 w-full rounded-lg border border-border-strong bg-surface px-3 text-base focus-visible:outline-2 focus-visible:outline-focus user-invalid:border-danger-foreground";
const button =
  "min-h-12 rounded-lg border border-border-strong px-4 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-focus disabled:opacity-60";
export function SubstituirAdminForm({
  initial,
  novaOperacaoId,
}: {
  initial: AdminTransferPresentation | null;
  novaOperacaoId: string;
}) {
  const [state, action, pending] = useActionState<TransferFormState, FormData>(
    adminTransferAction,
    { operation: initial },
  );
  const op = state.operation;
  const open =
    op && !["CANCELADA", "EXPIRADA", "CONCLUIDA"].includes(op.status);
  return (
    <div className="mt-6 grid max-w-xl gap-6">
      <p className="text-sm leading-6 text-secondary">
        Prepare uma conta administrativa separada. Você continua como Admin até
        o sucessor definir a senha definitiva e confirmar que assume. A
        candidatura vale por 24 horas; reemitir a senha não amplia esse prazo.
      </p>
      {state.error && (
        <p role="alert" className="text-sm text-danger-foreground">
          {state.error}
        </p>
      )}
      {state.password && (
        <section
          aria-label="Senha temporária emitida"
          className="grid gap-3 rounded-xl border border-border bg-surface p-5"
        >
          <h2 className="font-semibold">Copie a senha temporária agora</h2>
          <p className="text-sm text-secondary">
            Ela é exibida somente nesta emissão. Repasse fora do sistema. O
            sucessor deve entrar pela tela de login.
          </p>
          <output className="break-all select-all rounded-lg bg-background p-3 font-mono text-lg">
            {state.password}
          </output>
          <p className="text-sm">
            Válida até{" "}
            {op?.credencialExpiraEm &&
              new Date(op.credencialExpiraEm).toLocaleString("pt-BR")}
            . Se perder a senha, emita outra.
          </p>
        </section>
      )}
      {op && (
        <section
          aria-label="Situação da substituição"
          className="grid gap-3 rounded-xl border border-border bg-surface p-5"
        >
          <h2 className="font-semibold">{labels[op.status]}</h2>
          <dl className="grid gap-2 text-sm">
            <div>
              <dt className="text-secondary">Conta candidata</dt>
              <dd className="break-all">{op.email}</dd>
            </div>
            <div>
              <dt className="text-secondary">Prazo da candidatura</dt>
              <dd>{new Date(op.expiraEm).toLocaleString("pt-BR")}</dd>
            </div>
          </dl>
          {op.inconsistente && (
            <p role="alert" className="text-sm text-danger-foreground">
              Há uma pendência crítica. A candidatura permanece sem acesso ao
              sistema; retome a operação para conferir o resultado.
            </p>
          )}
          {open && (
            <div className="grid gap-3">
              <form action={action} className="grid gap-3">
                <AccessContextField />
                <input type="hidden" name="id" value={op.id} />
                <input type="hidden" name="versao" value={op.versao} />
                <button
                  className={button}
                  name="acao"
                  value="RETOMAR"
                  disabled={pending}
                >
                  {pending ? <LoadingLabel>Processando…</LoadingLabel> : "Atualizar e retomar"}
                </button>
                {["PRONTA", "CONFIRMANDO"].includes(op.status) && (
                  <button
                    className={button}
                    name="acao"
                    value="REEMITIR"
                    disabled={pending}
                  >
                    Reemitir senha e encerrar acessos da candidatura
                  </button>
                )}
              </form>
              <form action={action} className="grid gap-3">
                <AccessContextField />
                <input type="hidden" name="id" value={op.id} />
                <input type="hidden" name="versao" value={op.versao} />
                <label className="flex items-center gap-3 text-sm">
                  <input
                    type="checkbox"
                    name="confirmarCancelamento"
                    required
                    className="size-5"
                  />
                  Confirmo o cancelamento desta candidatura
                </label>
                <button
                  className={button}
                  name="acao"
                  value="CANCELAR"
                  disabled={pending}
                >
                  Cancelar candidatura
                </button>
              </form>
            </div>
          )}
        </section>
      )}
      {!open && (
        <form
          action={action}
          className="grid gap-5 rounded-xl border border-border bg-surface p-5"
        >
          <AccessContextField />
          <input type="hidden" name="acao" value="INICIAR" />
          <input
            type="hidden"
            name="operacaoId"
            value={state.novaOperacaoId ?? novaOperacaoId}
          />
          <p id="corporate-email-hint" className="text-sm text-secondary">
            Use um e-mail exclusivo @cifraengenharia.com.br. Uma conta existente
            não será convertida. Todos os campos são obrigatórios.
          </p>
          <label
            htmlFor="candidate-email"
            className="grid gap-2 text-sm font-medium"
          >
            E-mail do novo Admin
            <input
              id="candidate-email"
              name="email"
              defaultValue={state.solicitacao?.email ?? ""}
              type="email"
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              maxLength={320}
              required
              aria-describedby="corporate-email-hint"
              className={field}
            />
          </label>
          <label
            htmlFor="candidate-email-confirm"
            className="grid gap-2 text-sm font-medium"
          >
            Confirmar e-mail
            <input
              id="candidate-email-confirm"
              name="confirmacaoEmail"
              defaultValue={state.solicitacao?.confirmacaoEmail ?? ""}
              type="email"
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              maxLength={320}
              required
              aria-describedby="corporate-email-hint"
              className={field}
            />
          </label>
          <button
            className={`${button} bg-accent text-accent-contrast`}
            disabled={pending}
          >
            {pending ? <LoadingLabel>Preparando…</LoadingLabel> : "Preparar substituição"}
          </button>
        </form>
      )}
    </div>
  );
}
