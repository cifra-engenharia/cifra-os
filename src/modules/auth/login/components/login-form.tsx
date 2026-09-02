"use client";

import { useRef, useState } from "react";

import { useForm } from "@tanstack/react-form";
import Link from "next/link";

import { loginAction as defaultLoginAction } from "../actions/login.actions";
import type { LoginActionState } from "../services/login.service";

type LoginFormProps = {
  loginAction?: (input: unknown) => Promise<LoginActionState>;
};

const emailError = "Informe um e-mail válido.";
const passwordError = "Informe sua senha.";

function EyeIcon({ crossed = false }: { crossed?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-5"
    >
      <path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" />
      <circle cx="12" cy="12" r="2.5" />
      {crossed ? <path d="m4 4 16 16" /> : null}
    </svg>
  );
}

function LoadingIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      className="size-4 animate-spin"
    >
      <circle
        cx="12"
        cy="12"
        r="9"
        stroke="currentColor"
        strokeWidth="3"
        className="opacity-30"
      />
      <path
        d="M21 12a9 9 0 0 0-9-9"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}

function FieldError({ id, errors }: { id: string; errors: unknown[] }) {
  const message = errors.find((error) => typeof error === "string");

  if (typeof message !== "string") {
    return null;
  }

  return (
    <p
      id={id}
      role="alert"
      className="text-sm font-medium text-danger-foreground"
    >
      {message}
    </p>
  );
}

export function LoginForm({
  loginAction = defaultLoginAction,
}: LoginFormProps) {
  const emailInputRef = useRef<HTMLInputElement>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);
  const [publicError, setPublicError] = useState<string | null>(null);
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const form = useForm({
    defaultValues: {
      email: "",
      senha: "",
    },
    validators: {
      onSubmit: ({ value }) => {
        const fields: { email?: string; senha?: string } = {};

        if (!/^\S+@\S+[.]\S+$/.test(value.email.trim())) {
          fields.email = emailError;
        }

        if (value.senha.length === 0) {
          fields.senha = passwordError;
        }

        return Object.keys(fields).length > 0 ? { fields } : undefined;
      },
    },
    onSubmit: async ({ value }) => {
      setPublicError(null);
      const result = await loginAction(value);

      if (result.status === "ERRO") {
        setPublicError(result.mensagem);
        form.setFieldValue("senha", "");
        requestAnimationFrame(() => passwordInputRef.current?.focus());
      }
    },
    onSubmitInvalid: ({ value }) => {
      if (!/^\S+@\S+[.]\S+$/.test(value.email.trim())) {
        emailInputRef.current?.focus();
        return;
      }

      passwordInputRef.current?.focus();
    },
  });

  return (
    <main className="flex min-h-[100dvh] items-center bg-background px-4 py-4 text-foreground sm:px-6">
      <div className="mx-auto grid h-[min(640px,calc(100dvh-2rem))] min-h-[560px] w-full max-w-5xl overflow-hidden rounded-2xl border border-border bg-surface shadow-[0_24px_70px_rgba(31,41,55,0.10)] md:grid-cols-[0.82fr_1.18fr]">
        <section className="hidden flex-col justify-between bg-surface-muted p-10 text-foreground md:flex">
          <div>
            <p className="text-sm font-semibold tracking-[0.12em] text-accent-foreground">
              CIFRA OS
            </p>
            <h1 className="mt-8 max-w-sm text-4xl font-semibold leading-tight tracking-tight">
              Acesse seu ambiente de trabalho.
            </h1>
            <p className="mt-5 max-w-sm text-base leading-7 text-disabled">
              Entre com suas credenciais para acessar os módulos liberados para
              o seu perfil.
            </p>
          </div>
          <p className="max-w-sm border-l-2 border-accent-border pl-4 text-sm leading-6 text-disabled">
            Seu acesso é protegido e vinculado à sua conta corporativa.
          </p>
        </section>

        <section className="flex items-center px-6 py-8 sm:px-10 lg:px-14">
          <form
            noValidate
            className="mx-auto w-full max-w-xl"
            onSubmit={(event) => {
              event.preventDefault();
              event.stopPropagation();
              void form.handleSubmit();
            }}
          >
            <p className="text-sm font-semibold tracking-[0.12em] text-accent-foreground md:hidden">
              CIFRA OS
            </p>
            <h2 className="mt-4 text-3xl font-semibold tracking-tight md:mt-0">
              Acesso ao sistema
            </h2>
            <p className="mt-3 text-sm leading-6 text-secondary">
              Informe seu e-mail e sua senha para continuar.
            </p>

            <div className="mt-8 grid gap-5">
              <form.Field
                name="email"
                validators={{
                  onSubmit: ({ value }) =>
                    /^\S+@\S+[.]\S+$/.test(value.trim())
                      ? undefined
                      : emailError,
                }}
              >
                {(field) => {
                  const errorId = `${field.name}-error`;
                  const hasError = !field.state.meta.isValid;

                  return (
                    <div className="grid gap-2">
                      <label
                        htmlFor={field.name}
                        className="text-sm font-semibold text-secondary"
                      >
                        E-mail
                      </label>
                      <input
                        ref={emailInputRef}
                        id={field.name}
                        name={field.name}
                        type="email"
                        autoComplete="email"
                        value={field.state.value}
                        aria-invalid={hasError}
                        aria-describedby={hasError ? errorId : undefined}
                        onBlur={field.handleBlur}
                        onChange={(event) =>
                          field.handleChange(event.target.value)
                        }
                        className="h-12 rounded-xl border border-border-strong bg-surface px-4 text-base outline-none transition focus:border-focus focus:ring-4 focus:ring-focus/30 aria-invalid:border-danger"
                      />
                      <FieldError
                        id={errorId}
                        errors={field.state.meta.errors}
                      />
                    </div>
                  );
                }}
              </form.Field>

              <form.Field
                name="senha"
                validators={{
                  onSubmit: ({ value }) =>
                    value.length > 0 ? undefined : passwordError,
                }}
              >
                {(field) => {
                  const errorId = `${field.name}-error`;
                  const hasError = !field.state.meta.isValid;

                  return (
                    <div className="grid gap-2">
                      <label
                        htmlFor={field.name}
                        className="text-sm font-semibold text-secondary"
                      >
                        Senha
                      </label>
                      <div className="relative">
                        <input
                          ref={passwordInputRef}
                          id={field.name}
                          name={field.name}
                          type={isPasswordVisible ? "text" : "password"}
                          autoComplete="current-password"
                          value={field.state.value}
                          aria-invalid={hasError}
                          aria-describedby={hasError ? errorId : undefined}
                          onBlur={field.handleBlur}
                          onChange={(event) =>
                            field.handleChange(event.target.value)
                          }
                          className="h-12 w-full rounded-xl border border-border-strong bg-surface px-4 pr-12 text-base outline-none transition focus:border-focus focus:ring-4 focus:ring-focus/30 aria-invalid:border-danger"
                        />
                        <button
                          type="button"
                          aria-label={
                            isPasswordVisible
                              ? "Ocultar senha"
                              : "Mostrar senha"
                          }
                          aria-pressed={isPasswordVisible}
                          onClick={() =>
                            setIsPasswordVisible((isVisible) => !isVisible)
                          }
                          className="absolute inset-y-0 right-0 inline-flex w-12 cursor-pointer items-center justify-center rounded-r-xl text-muted transition-colors hover:text-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus"
                        >
                          <EyeIcon crossed={isPasswordVisible} />
                        </button>
                      </div>
                      <FieldError
                        id={errorId}
                        errors={field.state.meta.errors}
                      />
                    </div>
                  );
                }}
              </form.Field>
            </div>

            {publicError ? (
              <p
                role="alert"
                className="mt-5 rounded-xl border border-danger/35 bg-danger-soft px-4 py-3 text-sm leading-6 text-danger-foreground"
              >
                {publicError}
              </p>
            ) : null}

            <div className="mt-8 grid gap-4">
              <form.Subscribe selector={(state) => state.isSubmitting}>
                {(isSubmitting) => (
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="inline-flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-accent px-5 text-sm font-bold text-accent-contrast transition hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-focus/40 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {isSubmitting ? (
                      <>
                        <LoadingIcon />
                        Entrando...
                      </>
                    ) : (
                      "Entrar"
                    )}
                  </button>
                )}
              </form.Subscribe>
              <p className="text-center text-sm text-secondary">
                Ainda não tem acesso?{" "}
                <Link
                  href="/cadastro"
                  className="font-semibold text-foreground underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  Criar cadastro
                </Link>
              </p>
            </div>
          </form>
        </section>
      </div>
    </main>
  );
}
