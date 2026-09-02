"use client";

import { useRef, useState } from "react";

import { useForm } from "@tanstack/react-form";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { formatCpfInput } from "@/core/forms/input-masks";

import {
  consultarFuncionarioCadastroPublicoAction,
  criarCadastroPublicoAction,
  type ConsultarCadastroPublicoActionState,
  type CriarCadastroPublicoActionState,
} from "../actions/cadastro-publico.actions";

type CadastroStep = "IDENTIFICACAO" | "CREDENCIAIS";

type CadastroPublicoFormProps = {
  consultarAction?: (
    input: unknown,
  ) => Promise<ConsultarCadastroPublicoActionState>;
  criarAction?: (input: unknown) => Promise<CriarCadastroPublicoActionState>;
  onCadastroConcluido?: () => void;
};

const cpfError = "Informe um CPF válido com 11 dígitos.";
const emailError = "Informe seu e-mail @cifraengenharia.com.br.";
const passwordError = "A senha deve ter no mínimo 8 caracteres.";
const passwordConfirmationRequiredError = "Confirme a senha.";
const passwordConfirmationError = "As senhas devem ser iguais.";

type CredentialsFormValue = {
  email: string;
  senha: string;
  confirmarSenha: string;
};

function validateCredentials(value: CredentialsFormValue) {
  const fields: Partial<Record<keyof CredentialsFormValue, string>> = {};
  const email = value.email.trim().toLowerCase();

  if (!/^[^@\s]+@cifraengenharia[.]com[.]br$/.test(email)) {
    fields.email = emailError;
  }

  if (value.senha.length < 8) {
    fields.senha = passwordError;
  }

  if (value.confirmarSenha.length === 0) {
    fields.confirmarSenha = passwordConfirmationRequiredError;
  } else if (value.confirmarSenha !== value.senha) {
    fields.confirmarSenha = passwordConfirmationError;
  }

  return fields;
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

export function CadastroPublicoForm({
  consultarAction = consultarFuncionarioCadastroPublicoAction,
  criarAction = criarCadastroPublicoAction,
  onCadastroConcluido,
}: CadastroPublicoFormProps) {
  const router = useRouter();
  const cpfInputRef = useRef<HTMLInputElement>(null);
  const emailInputRef = useRef<HTMLInputElement>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);
  const passwordConfirmationInputRef = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<CadastroStep>("IDENTIFICACAO");
  const [nomeMascarado, setNomeMascarado] = useState("");
  const [vinculoTemporario, setVinculoTemporario] = useState("");
  const [publicError, setPublicError] = useState<string | null>(null);

  const cpfForm = useForm({
    defaultValues: {
      cpf: "",
    },
    onSubmit: async ({ value }) => {
      setPublicError(null);
      const result = await consultarAction(value);

      if (result.status === "ERRO") {
        setPublicError(result.mensagem);
        cpfInputRef.current?.focus();
        return;
      }

      setNomeMascarado(result.nomeMascarado);
      setVinculoTemporario(result.vinculoTemporario);
      setStep("CREDENCIAIS");
      setPublicError(null);
      requestAnimationFrame(() => emailInputRef.current?.focus());
    },
    onSubmitInvalid: () => {
      cpfInputRef.current?.focus();
    },
  });

  const credentialsForm = useForm({
    defaultValues: {
      email: "",
      senha: "",
      confirmarSenha: "",
    },
    validators: {
      onSubmit: ({ value }) => {
        const fields = validateCredentials(value);

        return Object.keys(fields).length > 0 ? { fields } : undefined;
      },
    },
    onSubmit: async ({ value }) => {
      setPublicError(null);
      const result = await criarAction({
        vinculoTemporario,
        email: value.email,
        senha: value.senha,
        confirmarSenha: value.confirmarSenha,
      });

      if (result.status === "ERRO") {
        setPublicError(result.mensagem);
        credentialsForm.setFieldValue("senha", "");
        credentialsForm.setFieldValue("confirmarSenha", "");
        requestAnimationFrame(() => passwordInputRef.current?.focus());
        return;
      }

      credentialsForm.reset();

      if (onCadastroConcluido) {
        onCadastroConcluido();
        return;
      }

      router.push("/cadastro/verifique-seu-email");
    },
    onSubmitInvalid: ({ value }) => {
      const fields = validateCredentials(value);

      if (fields.email) {
        emailInputRef.current?.focus();
      } else if (fields.senha) {
        passwordInputRef.current?.focus();
      } else if (fields.confirmarSenha) {
        passwordConfirmationInputRef.current?.focus();
      }
    },
  });

  function voltarParaIdentificacao() {
    credentialsForm.reset();
    setNomeMascarado("");
    setVinculoTemporario("");
    setPublicError(null);
    setStep("IDENTIFICACAO");
    requestAnimationFrame(() => cpfInputRef.current?.focus());
  }

  return (
    <main className="min-h-[100dvh] bg-background px-4 py-6 text-foreground sm:px-6 sm:py-10 md:flex md:items-center md:py-4">
      <div className="mx-auto grid min-h-[calc(100dvh-3rem)] w-full max-w-5xl overflow-hidden rounded-2xl border border-border bg-surface shadow-[0_24px_70px_rgba(31,41,55,0.10)] md:h-[min(680px,calc(100dvh-2rem))] md:min-h-0 md:grid-cols-[0.82fr_1.18fr] dark:shadow-[0_24px_70px_rgba(0,0,0,0.32)]">
        <section className="flex flex-col justify-between bg-surface-muted p-7 text-foreground sm:p-10">
          <div>
            <p className="text-sm font-semibold tracking-[0.12em] text-accent-foreground">
              CIFRA OS
            </p>
            <h1 className="mt-8 max-w-sm text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
              Seu acesso começa com um vínculo seguro.
            </h1>
            <p className="mt-5 max-w-sm text-base leading-7 text-disabled">
              Confirme seu cadastro funcional e use seu e-mail corporativo para
              solicitar acesso ao sistema.
            </p>
          </div>

          <p className="mt-12 max-w-sm border-l-2 border-accent-border pl-4 text-sm leading-6 text-disabled">
            O acesso aos módulos será liberado posteriormente pelo setor
            responsável.
          </p>
        </section>

        <section className="flex items-center px-6 py-10 sm:px-10 md:py-8 lg:px-14">
          <div className="w-full max-w-xl">
            <nav aria-label="Progresso do cadastro" className="mb-10 md:mb-8">
              <ol className="grid grid-cols-2 gap-3 text-sm">
                <li
                  aria-current={step === "IDENTIFICACAO" ? "step" : undefined}
                  className={
                    step === "IDENTIFICACAO"
                      ? "border-b-2 border-accent pb-3 font-semibold text-foreground"
                      : "border-b border-border pb-3 text-muted"
                  }
                >
                  Identificação
                </li>
                <li
                  aria-current={step === "CREDENCIAIS" ? "step" : undefined}
                  className={
                    step === "CREDENCIAIS"
                      ? "border-b-2 border-accent pb-3 font-semibold text-foreground"
                      : "border-b border-border pb-3 text-muted"
                  }
                >
                  Credenciais
                </li>
              </ol>
            </nav>

            {step === "IDENTIFICACAO" ? (
              <form
                noValidate
                onSubmit={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  void cpfForm.handleSubmit();
                }}
              >
                <h2 className="text-2xl font-semibold tracking-tight">
                  Confirme seu CPF
                </h2>
                <p className="mt-3 max-w-md text-sm leading-6 text-secondary">
                  Informe o CPF cadastrado pelo RH para localizar seu vínculo
                  funcional.
                </p>

                <div className="mt-8 md:mt-6">
                  <cpfForm.Field
                    name="cpf"
                    validators={{
                      onSubmit: ({ value }) =>
                        /^\d{11}$/.test(value.replace(/\D/g, ""))
                          ? undefined
                          : cpfError,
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
                            CPF
                          </label>
                          <input
                            ref={cpfInputRef}
                            id={field.name}
                            name={field.name}
                            type="text"
                            inputMode="numeric"
                            autoComplete="off"
                            placeholder="000.000.000-00"
                            maxLength={14}
                            value={field.state.value}
                            aria-invalid={hasError}
                            aria-describedby={hasError ? errorId : undefined}
                            onBlur={field.handleBlur}
                            onChange={(event) =>
                              field.handleChange(
                                formatCpfInput(event.target.value),
                              )
                            }
                            className="h-12 w-full rounded-xl border border-border-strong bg-surface px-4 text-base text-foreground outline-none transition placeholder:text-muted focus:border-focus focus:ring-4 focus:ring-focus/30 aria-invalid:border-danger aria-invalid:focus:ring-danger/25"
                          />
                          <FieldError
                            id={errorId}
                            errors={field.state.meta.errors}
                          />
                        </div>
                      );
                    }}
                  </cpfForm.Field>
                </div>

                {publicError ? (
                  <p
                    role="alert"
                    className="mt-5 rounded-xl border border-danger/35 bg-danger-soft px-4 py-3 text-sm leading-6 text-danger-foreground"
                  >
                    {publicError}
                  </p>
                ) : null}

                <div className="mt-8 grid gap-4 md:mt-6">
                  <cpfForm.Subscribe selector={(state) => state.isSubmitting}>
                    {(isSubmitting) => (
                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="inline-flex h-12 w-full items-center justify-center whitespace-nowrap rounded-xl bg-accent px-5 text-sm font-bold text-accent-contrast transition hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-focus/40 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {isSubmitting ? "Consultando..." : "Continuar"}
                      </button>
                    )}
                  </cpfForm.Subscribe>

                  <Link
                    href="/login"
                    className="justify-self-center text-sm font-semibold text-secondary underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                  >
                    Voltar ao login
                  </Link>
                </div>
              </form>
            ) : (
              <form
                noValidate
                onSubmit={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  void credentialsForm.handleSubmit();
                }}
              >
                <h2 className="text-2xl font-semibold tracking-tight">
                  Crie suas credenciais
                </h2>
                <p className="mt-3 text-sm leading-6 text-secondary">
                  Funcionário localizado:{" "}
                  <strong className="font-semibold text-foreground">
                    {nomeMascarado}
                  </strong>
                </p>

                <div className="mt-8 grid gap-5 md:mt-6 md:gap-4">
                  <credentialsForm.Field name="email">
                    {(field) => {
                      const errorId = `${field.name}-error`;
                      const errors = field.state.meta.errors;
                      const hasError = !field.state.meta.isValid;

                      return (
                        <div className="grid gap-2">
                          <label
                            htmlFor={field.name}
                            className="text-sm font-semibold text-secondary"
                          >
                            E-mail corporativo
                          </label>
                          <input
                            ref={emailInputRef}
                            id={field.name}
                            name={field.name}
                            type="email"
                            autoComplete="email"
                            placeholder="nome@cifraengenharia.com.br"
                            value={field.state.value}
                            aria-invalid={hasError}
                            aria-describedby={hasError ? errorId : undefined}
                            onBlur={field.handleBlur}
                            onChange={(event) =>
                              field.handleChange(event.target.value)
                            }
                            className="h-12 w-full rounded-xl border border-border-strong bg-surface px-4 text-base text-foreground outline-none transition placeholder:text-muted focus:border-focus focus:ring-4 focus:ring-focus/30 aria-invalid:border-danger aria-invalid:focus:ring-danger/25"
                          />
                          <FieldError id={errorId} errors={errors} />
                        </div>
                      );
                    }}
                  </credentialsForm.Field>

                  <credentialsForm.Field name="senha">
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
                          <input
                            ref={passwordInputRef}
                            id={field.name}
                            name={field.name}
                            type="password"
                            autoComplete="new-password"
                            minLength={8}
                            value={field.state.value}
                            aria-invalid={hasError}
                            aria-describedby={
                              hasError ? errorId : `${field.name}-description`
                            }
                            onBlur={field.handleBlur}
                            onChange={(event) =>
                              field.handleChange(event.target.value)
                            }
                            className="h-12 w-full rounded-xl border border-border-strong bg-surface px-4 text-base text-foreground outline-none transition focus:border-focus focus:ring-4 focus:ring-focus/30 aria-invalid:border-danger aria-invalid:focus:ring-danger/25"
                          />
                          <p
                            id={`${field.name}-description`}
                            className="text-sm text-muted"
                          >
                            Use no mínimo 8 caracteres.
                          </p>
                          <FieldError
                            id={errorId}
                            errors={field.state.meta.errors}
                          />
                        </div>
                      );
                    }}
                  </credentialsForm.Field>

                  <credentialsForm.Field name="confirmarSenha">
                    {(field) => {
                      const errorId = `${field.name}-error`;
                      const hasError = !field.state.meta.isValid;

                      return (
                        <div className="grid gap-2">
                          <label
                            htmlFor={field.name}
                            className="text-sm font-semibold text-secondary"
                          >
                            Confirmar senha
                          </label>
                          <input
                            ref={passwordConfirmationInputRef}
                            id={field.name}
                            name={field.name}
                            type="password"
                            autoComplete="new-password"
                            minLength={8}
                            value={field.state.value}
                            aria-invalid={hasError}
                            aria-describedby={hasError ? errorId : undefined}
                            onBlur={field.handleBlur}
                            onChange={(event) =>
                              field.handleChange(event.target.value)
                            }
                            className="h-12 w-full rounded-xl border border-border-strong bg-surface px-4 text-base text-foreground outline-none transition focus:border-focus focus:ring-4 focus:ring-focus/30 aria-invalid:border-danger aria-invalid:focus:ring-danger/25"
                          />
                          <FieldError
                            id={errorId}
                            errors={field.state.meta.errors}
                          />
                        </div>
                      );
                    }}
                  </credentialsForm.Field>
                </div>

                {publicError ? (
                  <p
                    role="alert"
                    className="mt-5 rounded-xl border border-danger/35 bg-danger-soft px-4 py-3 text-sm leading-6 text-danger-foreground"
                  >
                    {publicError}
                  </p>
                ) : null}

                <div className="mt-8 grid gap-4 md:mt-6">
                  <credentialsForm.Subscribe
                    selector={(state) => state.isSubmitting}
                  >
                    {(isSubmitting) => (
                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="inline-flex h-12 w-full items-center justify-center whitespace-nowrap rounded-xl bg-accent px-5 text-sm font-bold text-accent-contrast transition hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-focus/40 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {isSubmitting
                          ? "Criando cadastro..."
                          : "Criar cadastro"}
                      </button>
                    )}
                  </credentialsForm.Subscribe>

                  <button
                    type="button"
                    onClick={voltarParaIdentificacao}
                    className="justify-self-center text-sm font-semibold text-secondary underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                  >
                    Informar outro CPF
                  </button>
                </div>
              </form>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
