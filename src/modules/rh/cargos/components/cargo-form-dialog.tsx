"use client";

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
    if (state.status === "SUCESSO") {
      void queryClient.invalidateQueries({ queryKey: cargoQueryKeys.all });
      void queryClient.invalidateQueries({
        queryKey: funcionarioQueryKeys.all,
      });
      onClose();
    }
  }, [onClose, queryClient, state.status]);

  return (
    <div className="fixed inset-0 z-[80] grid place-items-center bg-slate-950/40 p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="cargo-dialog-title"
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl shadow-slate-950/20"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-amber-700">
              RH/DP
            </p>
            <h2
              id="cargo-dialog-title"
              className="mt-1 text-xl font-semibold text-[#19191a]"
            >
              {cargo ? "Editar cargo" : "Novo cargo"}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Fechar"
            onClick={onClose}
            className="grid size-9 cursor-pointer place-items-center rounded-lg text-slate-500 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
          >
            <IconX aria-hidden="true" size={20} />
          </button>
        </div>

        <form action={formAction} className="mt-6 grid gap-5">
          {cargo ? (
            <>
              <input type="hidden" name="id" value={cargo.id} />
              <input type="hidden" name="versao" value={cargo.versao} />
            </>
          ) : null}
          <label className="grid gap-2 text-sm font-semibold text-slate-700">
            Nome
            <input
              name="nome"
              required
              maxLength={150}
              defaultValue={cargo?.nome}
              className="h-11 rounded-xl border border-slate-300 px-3 text-[#19191a] outline-none focus:border-amber-600 focus:ring-4 focus:ring-amber-500/15"
            />
          </label>
          <div className="grid gap-2 text-sm font-semibold text-slate-700">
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

          {state.status === "ERRO" ? (
            <p role="alert" className="text-sm font-medium text-red-700">
              {state.mensagem}
            </p>
          ) : null}

          <div className="flex justify-end gap-3 border-t border-slate-100 pt-5">
            <button
              type="button"
              onClick={onClose}
              className="h-10 cursor-pointer rounded-xl px-4 text-sm font-semibold text-slate-600 hover:bg-slate-100"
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
      className="h-10 min-w-32 cursor-pointer rounded-xl bg-amber-400 px-4 text-sm font-bold text-slate-950 hover:bg-amber-300 disabled:cursor-wait disabled:opacity-60"
    >
      {pending ? "Salvando..." : label}
    </button>
  );
}
