"use client";
import { LoadingLabel } from "@/components/ui/loading-indicator";
import Link from "next/link";
import { useActionState, useState } from "react";
import {
  assumeAdminAction,
  type AssumeFormState,
} from "../substituicao-admin.actions";

export function AssumirAdminForm({
  operacaoId,
  versao,
  email,
  expiraEm,
}: {
  operacaoId: string;
  versao: number;
  email: string;
  expiraEm: string;
}) {
  const [state, action, pending] = useActionState<AssumeFormState, FormData>(
    assumeAdminAction,
    { completed: false },
  );
  const [visible, setVisible] = useState(false);
  if (state.completed)
    return (
      <section className="mx-auto mt-16 grid max-w-md gap-5 rounded-2xl border border-border bg-surface p-8">
        <h1 className="text-2xl font-semibold">Você assumiu a administração</h1>
        <p>
          As sessões anteriores foram encerradas. Entre com sua senha definitiva
          para acessar o sistema.
        </p>
        <Link
          href="/login"
          className="font-semibold text-accent-foreground underline"
        >
          Entrar com a senha definitiva
        </Link>
      </section>
    );
  return (
    <form
      action={action}
      className="mx-auto mt-16 grid w-full max-w-md gap-5 rounded-2xl border border-border bg-surface p-8"
    >
      <h1 className="text-2xl font-semibold">Assumir administração</h1>
      <p className="break-all text-sm text-secondary">Conta: {email}</p>
      <p className="text-sm text-secondary">
        Confirme até {new Date(expiraEm).toLocaleString("pt-BR")}. Após
        concluir, entre novamente com a senha definitiva. Todos os campos são
        obrigatórios.
      </p>
      <input type="hidden" name="operacaoId" value={operacaoId} />
      <input type="hidden" name="versao" value={state.versao ?? versao} />
      <p id="candidate-password-hint" className="text-sm text-secondary">
        Crie uma senha definitiva conforme a política de segurança da
        organização e repita o mesmo valor abaixo.
      </p>
      {[
        { name: "password", label: "Nova senha" },
        { name: "confirmation", label: "Confirmar nova senha" },
      ].map(({ name, label }) => (
        <label
          key={name}
          htmlFor={`candidate-${name}`}
          className="grid gap-2 text-sm font-medium"
        >
          {label}
          <input
            id={`candidate-${name}`}
            name={name}
            type={visible ? "text" : "password"}
            autoComplete="new-password"
            maxLength={1024}
            required
            aria-describedby="candidate-password-hint"
            className="h-12 rounded-lg border border-border-strong bg-surface px-3 text-base focus-visible:outline-2 focus-visible:outline-focus user-invalid:border-danger-foreground"
          />
        </label>
      ))}
      <button
        type="button"
        aria-pressed={visible}
        onClick={() => setVisible((value) => !value)}
        className="min-h-12 text-sm font-semibold text-accent-foreground"
      >
        {visible ? "Ocultar senhas" : "Mostrar senhas"}
      </button>
      <label className="flex items-start gap-3 text-sm">
        <input
          name="assumir"
          type="checkbox"
          required
          className="mt-1 size-5 shrink-0"
        />
        Confirmo que esta é minha conta administrativa e que assumo como novo
        Admin do CIFRA OS.
      </label>
      {state.error && (
        <p role="alert" className="text-sm text-danger-foreground">
          {state.error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="min-h-12 rounded-lg bg-accent px-4 font-semibold text-accent-contrast focus-visible:outline-2 focus-visible:outline-focus disabled:opacity-60"
      >
        {pending ? <LoadingLabel>Confirmando…</LoadingLabel> : "Definir senha e assumir administração"}
      </button>
    </form>
  );
}
