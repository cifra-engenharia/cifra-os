"use client";

import { LoadingLabel } from "@/components/ui/loading-indicator";
import { AccessContextField } from "@/modules/auth/incorporacao/incorporacao.client";

import { useActionState, useEffect } from "react";
import { useFormStatus } from "react-dom";

import { IconX } from "@tabler/icons-react";
import { useQueryClient } from "@tanstack/react-query";

import type { CategoriaCargo } from "@/generated/prisma/client";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "@/components/ui/toast";

import { createCargoAction, updateCargoAction } from "../cargos.actions";
import { INITIAL_CARGO_ACTION_STATE } from "../cargos.action-state";
import { CARGO_CATEGORY_LABELS } from "../cargos.constants";
import { cargoQueryKeys } from "../cargos.queries";
import { funcionarioQueryKeys } from "../../funcionarios/funcionarios.queries";

export type EditableCargo = {
  id: string;
  nome: string;
  categoria: CategoriaCargo;
  versao: number;
};

export function CargoFormDialog({
  cargo,
  onClose,
}: {
  cargo: EditableCargo | null;
  onClose(): void;
}) {
  const queryClient = useQueryClient();
  const action = cargo ? updateCargoAction : createCargoAction;
  const [state, formAction] = useActionState(
    action,
    INITIAL_CARGO_ACTION_STATE,
  );

  useEffect(() => {
    if (state.status === "ERRO") {
      toast.error(state.mensagem);
      return;
    }

    if (state.status !== "SUCESSO") return;

    void queryClient.invalidateQueries({ queryKey: cargoQueryKeys.all });
    void queryClient.invalidateQueries({
      queryKey: funcionarioQueryKeys.all,
    });
    toast.success(state.mensagem);
    onClose();
  }, [onClose, queryClient, state]);

  return (
    <div className="fixed inset-0 z-[80] grid place-items-center bg-overlay p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="cargo-dialog-title"
        className="w-full max-w-lg rounded-2xl border border-border bg-surface p-6 shadow-2xl shadow-slate-950/20"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent-foreground">
              RH/DP
            </p>
            <h2
              id="cargo-dialog-title"
              className="mt-1 text-xl font-semibold text-foreground"
            >
              {cargo ? "Editar cargo" : "Novo cargo"}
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
          <AccessContextField />
          {cargo ? (
            <>
              <input type="hidden" name="id" value={cargo.id} />
              <input type="hidden" name="versao" value={cargo.versao} />
            </>
          ) : null}
          <label className="grid gap-2 text-sm font-semibold text-secondary">
            Nome
            <input
              name="nome"
              required
              maxLength={150}
              defaultValue={cargo?.nome}
              className="h-11 rounded-xl border border-border-strong px-3 text-foreground outline-none focus:border-focus focus:ring-4 focus:ring-focus/25"
            />
          </label>
          <div className="grid gap-2 text-sm font-semibold text-secondary">
            <span>Categoria</span>
            <Select
              name="categoria"
              required
              defaultValue={cargo?.categoria ?? "OPERACIONAL"}
            >
              <SelectTrigger aria-label="Categoria">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(CARGO_CATEGORY_LABELS).map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex justify-end gap-3 border-t border-border pt-5">
            <button
              type="button"
              onClick={onClose}
              className="h-10 cursor-pointer rounded-xl px-4 text-sm font-semibold text-secondary hover:bg-surface-strong"
            >
              Cancelar
            </button>
            <SubmitButton label={cargo ? "Salvar alterações" : "Criar cargo"} />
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
      {pending ? <LoadingLabel>Salvando...</LoadingLabel> : label}
    </button>
  );
}
