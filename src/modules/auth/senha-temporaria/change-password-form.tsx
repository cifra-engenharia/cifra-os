"use client";

import { LoadingLabel } from "@/components/ui/loading-indicator";
import { useActionState } from "react";

import { changeMandatoryPasswordAction } from "./change-password.actions";

export function ChangePasswordForm() {
  const [state, action, pending] = useActionState(
    changeMandatoryPasswordAction,
    { error: null },
  );
  return (
    <form
      action={action}
      className="mx-auto mt-16 grid w-full max-w-md gap-5 rounded-2xl border border-border bg-surface p-8"
    >
      <h1 className="text-2xl font-semibold">Troca obrigatória de senha</h1>
      <p className="text-sm text-secondary">
        Defina uma senha definitiva para continuar.
      </p>
      <label className="grid gap-2 text-sm font-medium">
        Nova senha
        <input
          name="password"
          type="password"
          autoComplete="new-password"
          required
          className="h-11 rounded-lg border border-border-strong px-3"
        />
      </label>
      <label className="grid gap-2 text-sm font-medium">
        Confirmar nova senha
        <input
          name="confirmation"
          type="password"
          autoComplete="new-password"
          required
          className="h-11 rounded-lg border border-border-strong px-3"
        />
      </label>
      {state.error ? (
        <p role="alert" className="text-sm text-danger-foreground">
          {state.error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="h-11 rounded-lg bg-accent px-4 font-semibold text-accent-contrast disabled:opacity-60"
      >
        {pending ? <LoadingLabel>Alterando...</LoadingLabel> : "Alterar senha"}
      </button>
    </form>
  );
}
