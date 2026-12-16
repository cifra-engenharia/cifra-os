"use client";

import { LoadingLabel } from "@/components/ui/loading-indicator";
import { AccessContextField } from "@/modules/auth/incorporacao/incorporacao.client";

import { useActionState, useEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";
import { IconBan } from "@tabler/icons-react";
import { toast } from "@/components/ui/toast";
import { INITIAL_CONTRATO_ACTION_STATE } from "../contratos.action-state";
import {
  inactivateContratoAction,
  reactivateContratoAction,
} from "../contratos.actions";

export function ContratoStatusActions({
  id,
  codigo,
  ativo,
  versao,
  canInactivate,
  canReactivate,
}: {
  id: string;
  codigo: string | null;
  ativo: boolean;
  versao: number;
  canInactivate: boolean;
  canReactivate: boolean;
}) {
  if (!(ativo ? canInactivate : canReactivate)) return null;
  return (
    <ContratoStatusAction
      id={id}
      codigo={codigo}
      ativo={ativo}
      versao={versao}
    />
  );
}
function ContratoStatusAction({
  id,
  codigo,
  ativo,
  versao,
}: {
  id: string;
  codigo: string | null;
  ativo: boolean;
  versao: number;
}) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const action = ativo ? inactivateContratoAction : reactivateContratoAction;
  const [state, formAction] = useActionState(
    action,
    INITIAL_CONTRATO_ACTION_STATE,
  );
  useEffect(() => {
    if (state.status === "ERRO") toast.error(state.mensagem);
    if (state.status === "SUCESSO") {
      toast.success(state.mensagem);
      router.refresh();
    }
  }, [router, state]);
  const verb = ativo ? "Inativar" : "Reativar";
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`inline-flex items-center gap-1.5 text-sm font-semibold ${
          ativo
            ? "py-0.5 text-danger-foreground hover:text-danger-foreground"
            : "rounded-xl border border-border-strong px-4 py-0.5 text-secondary"
        }`}
      >
        {ativo ? <IconBan aria-hidden="true" size={16} /> : null}
        {verb}
      </button>
      {open && state.status !== "SUCESSO" ? (
        <div className="fixed inset-0 z-[85] grid place-items-center bg-overlay p-4">
          <section
            role="alertdialog"
            aria-modal="true"
            className="w-full max-w-md rounded-2xl bg-surface p-6 shadow-2xl"
          >
            <h2 className="text-xl font-semibold">{verb} contrato?</h2>
            <p className="mt-3 text-sm text-secondary">
              Confirme a {ativo ? "inativação" : "reativação"} de{" "}
              <strong>{codigo ?? `Contrato sem identificação — ${id}`}</strong>.
            </p>
            <form action={formAction} className="mt-6">
              <AccessContextField />
              <input type="hidden" name="id" value={id} />
              <input type="hidden" name="versao" value={versao} />
              {!ativo ? (
                <label className="mt-3 grid gap-2 text-sm font-semibold">
                  Código
                  <input
                    name="codigo"
                    defaultValue={codigo ?? ""}
                    className="h-10 rounded-lg border border-border-strong px-3 font-normal"
                  />
                </label>
              ) : null}
              <label className="mt-3 grid gap-2 text-sm font-semibold">
                Justificativa (opcional)
                <textarea
                  name="justificativa"
                  rows={3}
                  className="rounded-lg border border-border-strong p-3 font-normal"
                />
              </label>
              <div className="mt-5 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="px-4 text-sm font-semibold text-secondary"
                >
                  Cancelar
                </button>
                <Submit
                  label={`Confirmar ${verb.toLowerCase()}`}
                  danger={ativo}
                />
              </div>
            </form>
          </section>
        </div>
      ) : null}
    </>
  );
}
function Submit({ label, danger }: { label: string; danger: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      disabled={pending}
      className={`rounded-xl px-4 py-2 text-sm font-bold ${danger ? "bg-danger text-danger-contrast" : "bg-accent text-accent-contrast"}`}
    >
      {pending ? <LoadingLabel>Aguarde...</LoadingLabel> : label}
    </button>
  );
}
