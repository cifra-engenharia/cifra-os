"use client";

import { useActionState, useEffect } from "react";
import { useFormStatus } from "react-dom";

import { IconX } from "@tabler/icons-react";
import { useQueryClient } from "@tanstack/react-query";

import { toast } from "@/components/ui/toast";

import { INITIAL_CLIENTE_ACTION_STATE } from "../clientes.action-state";
import { createClienteAction, updateClienteAction } from "../clientes.actions";
import { clienteQueryKeys } from "../clientes.queries";

export type EditableCliente = {
  id: string;
  nome: string;
  versao: number;
};

export function ClienteFormDialog({
  cliente,
  onClose,
  onSuccess,
}: {
  cliente: EditableCliente | null;
  onClose(): void;
  onSuccess(): void;
}) {
  const queryClient = useQueryClient();
  const action = cliente ? updateClienteAction : createClienteAction;
  const [state, formAction] = useActionState(
    action,
    INITIAL_CLIENTE_ACTION_STATE,
  );

  useEffect(() => {
    if (state.status === "ERRO") {
      toast.error(state.mensagem);
      return;
    }
    if (state.status !== "SUCESSO") return;
    void queryClient.invalidateQueries({ queryKey: clienteQueryKeys.all });
    toast.success(state.mensagem);
    onSuccess();
  }, [onSuccess, queryClient, state]);

  return (
    <div className="fixed inset-0 z-[80] grid place-items-center bg-overlay p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="cliente-dialog-title"
        className="w-full max-w-lg rounded-2xl border border-border bg-surface p-6 shadow-2xl shadow-slate-950/20"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent-foreground">
              Licitações
            </p>
            <h2
              id="cliente-dialog-title"
              className="mt-1 text-xl font-semibold text-foreground"
            >
              {cliente ? "Editar cliente" : "Novo cliente"}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Fechar"
            onClick={onClose}
            className="grid size-9 cursor-pointer place-items-center rounded-lg text-muted hover:bg-surface-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            <IconX aria-hidden="true" size={20} />
          </button>
        </div>

        <form action={formAction} className="mt-6 grid gap-5">
          {cliente ? (
            <>
              <input type="hidden" name="id" value={cliente.id} />
              <input type="hidden" name="versao" value={cliente.versao} />
            </>
          ) : null}
          <label className="grid gap-2 text-sm font-semibold text-secondary">
            Nome
            <input
              name="nome"
              required
              maxLength={200}
              autoFocus
              defaultValue={cliente?.nome}
              className="h-11 rounded-xl border border-border-strong px-3 text-foreground outline-none focus:border-focus focus:ring-4 focus:ring-focus/25"
            />
          </label>

          <div className="flex justify-end gap-3 border-t border-border pt-5">
            <button
              type="button"
              onClick={onClose}
              className="h-10 cursor-pointer rounded-xl px-4 text-sm font-semibold text-secondary hover:bg-surface-strong"
            >
              Cancelar
            </button>
            <SubmitButton
              label={cliente ? "Salvar alterações" : "Criar cliente"}
            />
          </div>
        </form>
      </section>
    </div>
  );
}

function SubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="h-10 min-w-32 cursor-pointer rounded-xl bg-accent px-4 text-sm font-bold text-accent-contrast hover:bg-accent-hover disabled:cursor-wait disabled:opacity-60"
    >
      {pending ? "Salvando..." : label}
    </button>
  );
}
