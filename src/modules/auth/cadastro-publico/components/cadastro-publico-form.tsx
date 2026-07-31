"use client";

import { useRef, useState } from "react";

import { useForm } from "@tanstack/react-form";
import Link from "next/link";
import { useRouter } from "next/navigation";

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

export function formatCpfInput(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 11);
  const first = digits.slice(0, 3);
  const second = digits.slice(3, 6);
  const third = digits.slice(6, 9);
  const verifier = digits.slice(9, 11);

  if (digits.length <= 3) {
    return first;
  }

  if (digits.length <= 6) {
    return `${first}.${second}`;
  }

  if (digits.length <= 9) {
    return `${first}.${second}.${third}`;
  }

  return `${first}.${second}.${third}-${verifier}`;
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
      className="text-sm font-medium text-red-700 dark:text-red-300"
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
    <main className="min-h-[100dvh] bg-[#f4f5f7] px-4 py-6 text-slate-950 sm:px-6 sm:py-10 md:flex md:items-center md:py-4 dark:bg-[#111418] dark:text-slate-100">
      <div className="mx-auto grid min-h-[calc(100dvh-3rem)] w-full max-w-5xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_24px_70px_rgba(31,41,55,0.10)] md:h-[min(680px,calc(100dvh-2rem))] md:min-h-0 md:grid-cols-[0.82fr_1.18fr] dark:border-slate-800 dark:bg-[#171b20] dark:shadow-[0_24px_70px_rgba(0,0,0,0.32)]">
        <section className="flex flex-col justify-between bg-[#18222d] p-7 text-slate-100 sm:p-10">
          <div>
            <p className="text-sm font-semibold tracking-[0.12em] text-amber-300">
              CIFRA OS
            </p>
            <h1 className="mt-8 max-w-sm text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
              Seu acesso começa com um vínculo seguro.
            </h1>
            <p className="mt-5 max-w-sm text-base leading-7 text-slate-300">
              Confirme seu cadastro funcional e use seu e-mail corporativo para
              solicitar acesso ao sistema.
            </p>
          </div>

          <p className="mt-12 max-w-sm border-l-2 border-amber-300 pl-4 text-sm leading-6 text-slate-300">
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
                      ? "border-b-2 border-amber-500 pb-3 font-semibold text-slate-950 dark:text-slate-100"
                      : "border-b border-slate-200 pb-3 text-slate-500 dark:border-slate-700 dark:text-slate-400"
                  }
                >
                  Identificação
                </li>
                <li
                  aria-current={step === "CREDENCIAIS" ? "step" : undefined}
                  className={
                    step === "CREDENCIAIS"
                      ? "border-b-2 border-amber-500 pb-3 font-semibold text-slate-950 dark:text-slate-100"
                      : "border-b border-slate-200 pb-3 text-slate-500 dark:border-slate-700 dark:text-slate-400"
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
                <p className="mt-3 max-w-md text-sm leading-6 text-slate-600 dark:text-slate-300">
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
                            className="text-sm font-semibold text-slate-800 dark:text-slate-200"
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
                            className="h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-base text-slate-950 outline-none transition placeholder:text-slate-500 focus:border-amber-600 focus:ring-4 focus:ring-amber-500/20 aria-invalid:border-red-600 aria-invalid:focus:ring-red-500/15 dark:border-slate-600 dark:bg-[#111418] dark:text-slate-100 dark:placeholder:text-slate-400"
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
                    className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm leading-6 text-red-800 dark:border-red-900/70 dark:bg-red-950/35 dark:text-red-200"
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
                        className="inline-flex h-12 w-full items-center justify-center whitespace-nowrap rounded-xl bg-amber-400 px-5 text-sm font-bold text-slate-950 transition hover:bg-amber-300 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-500/30 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {isSubmitting ? "Consultando..." : "Continuar"}
                      </button>
                    )}
                  </cpfForm.Subscribe>

                  <Link
                    href="/login"
                    className="justify-self-center text-sm font-semibold text-slate-600 underline-offset-4 hover:text-slate-950 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 dark:text-slate-300 dark:hover:text-white"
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
                <p className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-300">
                  Funcionário localizado:{" "}
                  <strong className="font-semibold text-slate-950 dark:text-white">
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
                            className="text-sm font-semibold text-slate-800 dark:text-slate-200"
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
                            className="h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-base text-slate-950 outline-none transition placeholder:text-slate-500 focus:border-amber-600 focus:ring-4 focus:ring-amber-500/20 aria-invalid:border-red-600 aria-invalid:focus:ring-red-500/15 dark:border-slate-600 dark:bg-[#111418] dark:text-slate-100 dark:placeholder:text-slate-400"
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
                            className="text-sm font-semibold text-slate-800 dark:text-slate-200"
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
                            className="h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-base text-slate-950 outline-none transition focus:border-amber-600 focus:ring-4 focus:ring-amber-500/20 aria-invalid:border-red-600 aria-invalid:focus:ring-red-500/15 dark:border-slate-600 dark:bg-[#111418] dark:text-slate-100"
                          />
                          <p
                            id={`${field.name}-description`}
                            className="text-sm text-slate-500 dark:text-slate-400"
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
                            className="text-sm font-semibold text-slate-800 dark:text-slate-200"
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
                            className="h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-base text-slate-950 outline-none transition focus:border-amber-600 focus:ring-4 focus:ring-amber-500/20 aria-invalid:border-red-600 aria-invalid:focus:ring-red-500/15 dark:border-slate-600 dark:bg-[#111418] dark:text-slate-100"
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
                    className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm leading-6 text-red-800 dark:border-red-900/70 dark:bg-red-950/35 dark:text-red-200"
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
                        className="inline-flex h-12 w-full items-center justify-center whitespace-nowrap rounded-xl bg-amber-400 px-5 text-sm font-bold text-slate-950 transition hover:bg-amber-300 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-500/30 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-60"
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
                    className="justify-self-center text-sm font-semibold text-slate-600 underline-offset-4 hover:text-slate-950 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 dark:text-slate-300 dark:hover:text-white"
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
