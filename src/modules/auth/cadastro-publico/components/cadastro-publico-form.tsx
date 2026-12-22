"use client";

import { LoadingLabel } from "@/components/ui/loading-indicator";
import { useState } from "react";
import { useForm } from "@tanstack/react-form";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { isUfLotacao } from "@/core/lotacao/estados";
import { EstadoLotacaoSelect } from "@/modules/auth/lotacao/estado-lotacao-select";

import { criarCadastroPublicoAction } from "../actions/cadastro-publico.actions";

const fields = [
  {
    name: "nome",
    label: "Nome completo",
    type: "text",
    autoComplete: "name",
    placeholder: "Seu nome completo",
    maxLength: 200,
  },
  {
    name: "email",
    label: "E-mail corporativo",
    type: "email",
    autoComplete: "email",
    placeholder: "nome@cifraengenharia.com.br",
  },
  { name: "ufLotacao" },
  {
    name: "senha",
    label: "Senha",
    type: "password",
    autoComplete: "new-password",
    description: "Use no mínimo 8 caracteres.",
  },
  {
    name: "confirmarSenha",
    label: "Confirmar senha",
    type: "password",
    autoComplete: "new-password",
  },
] as const;

type Credentials = Record<(typeof fields)[number]["name"], string>;

function validateCredentials(value: Credentials): Partial<Credentials> {
  const errors: Partial<Credentials> = {};
  const trimmedName = value.nome.trim();
  if (!trimmedName) {
    errors.nome = "Informe seu nome.";
  } else if (trimmedName.length > 200) {
    errors.nome = "O nome deve ter no máximo 200 caracteres.";
  }
  if (!/^[^@\s]+@cifraengenharia\.com\.br$/i.test(value.email.trim())) {
    errors.email = "Informe seu e-mail @cifraengenharia.com.br.";
  }
  if (Array.from(value.senha).length < 8) {
    errors.senha = "A senha deve ter no mínimo 8 caracteres.";
  }
  if (!value.confirmarSenha) {
    errors.confirmarSenha = "Confirme a senha.";
  } else if (value.confirmarSenha !== value.senha) {
    errors.confirmarSenha = "As senhas devem ser iguais.";
  }
  if (!isUfLotacao(value.ufLotacao)) {
    errors.ufLotacao = "Selecione seu estado de lotação.";
  }
  return errors;
}

export function CadastroPublicoForm({
  criarAction = criarCadastroPublicoAction,
}: {
  criarAction?: typeof criarCadastroPublicoAction;
}) {
  const router = useRouter();
  const [publicError, setPublicError] = useState<string | null>(null);
  const form = useForm({
    defaultValues: {
      nome: "",
      email: "",
      senha: "",
      confirmarSenha: "",
      ufLotacao: "",
    },
    validators: {
      onSubmit: ({ value }) => {
        const errors = validateCredentials(value);
        return Object.keys(errors).length > 0 ? { fields: errors } : undefined;
      },
    },
    onSubmitInvalid: ({ value }) => {
      const errors = validateCredentials(value);
      const [firstInvalid] = Object.keys(errors);
      if (firstInvalid) {
        document.getElementById(firstInvalid)?.focus();
      }
    },
    onSubmit: async ({ value }) => {
      const result = await criarAction(value);
      if (result.status === "ERRO") {
        setPublicError(result.mensagem);
        form.setFieldValue("senha", "");
        form.setFieldValue("confirmarSenha", "");
        document.getElementById("senha")?.focus();
        return;
      }

      form.reset();
      router.push("/cadastro/verifique-seu-email");
    },
  });

  return (
    <form
      method="post"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        setPublicError(null);
        void form.handleSubmit();
      }}
    >
      <h1 className="text-3xl font-semibold tracking-tight lg:text-4xl">
        Criar cadastro
      </h1>
      <p className="mt-2 text-sm text-secondary">
        Use seu e-mail corporativo para solicitar acesso.
      </p>
      <div className="mt-5 grid gap-x-4 gap-y-3 sm:grid-cols-2">
        {fields.map((config) =>
          config.name === "ufLotacao" ? (
            <div key={config.name} className="sm:col-span-2">
              <form.Field name="ufLotacao">
                {(field) => (
                  <EstadoLotacaoSelect
                    value={field.state.value}
                    onChange={field.handleChange}
                    error={field.state.meta.errors.find(
                      (error) => typeof error === "string",
                    )}
                  />
                )}
              </form.Field>
            </div>
          ) : (
            <form.Field key={config.name} name={config.name}>
              {(field) => {
                const error = field.state.meta.errors.find(
                  (value) => typeof value === "string",
                );
                const errorId = field.name + "-error";
                const description =
                  "description" in config ? config.description : undefined;
                const descriptionId = description
                  ? field.name + "-description"
                  : undefined;
                const describedBy = [descriptionId, error ? errorId : undefined]
                  .filter(Boolean)
                  .join(" ");

                return (
                  <div
                    className={`grid min-w-0 content-start gap-2 ${config.type === "password" ? "" : "sm:col-span-2"}`}
                  >
                    <label
                      htmlFor={field.name}
                      className="text-sm font-semibold text-secondary"
                    >
                      {config.label}
                    </label>
                    <Input
                      id={field.name}
                      name={field.name}
                      type={config.type}
                      autoComplete={config.autoComplete}
                      placeholder={
                        "placeholder" in config ? config.placeholder : undefined
                      }
                      maxLength={
                        "maxLength" in config ? config.maxLength : undefined
                      }
                      required
                      value={field.state.value}
                      aria-invalid={Boolean(error)}
                      aria-describedby={describedBy || undefined}
                      onBlur={field.handleBlur}
                      onChange={(event) =>
                        field.handleChange(event.target.value)
                      }
                      className="aria-invalid:border-danger"
                    />
                    {description ? (
                      <p id={descriptionId} className="text-sm text-secondary">
                        {description}
                      </p>
                    ) : null}
                    {error ? (
                      <p
                        id={errorId}
                        role="alert"
                        className="text-sm font-medium text-danger-foreground"
                      >
                        {error}
                      </p>
                    ) : null}
                  </div>
                );
              }}
            </form.Field>
          ),
        )}
      </div>

      {publicError ? (
        <p
          role="alert"
          className="mt-5 rounded-xl border border-danger/35 bg-danger-soft px-4 py-3 text-sm leading-6 text-danger-foreground"
        >
          {publicError}
        </p>
      ) : null}

      <div className="mt-5 grid gap-2">
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(isSubmitting) => (
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? (
                <LoadingLabel>Criando cadastro...</LoadingLabel>
              ) : (
                "Criar cadastro"
              )}
            </Button>
          )}
        </form.Subscribe>

        <Link
          href="/login"
          // Keep a field's blur validation from moving the link before click.
          onMouseDown={(event) => {
            if (event.button === 0) event.preventDefault();
          }}
          className="inline-flex min-h-11 items-center justify-self-center text-sm font-semibold text-foreground underline underline-offset-4 hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          Voltar ao login
        </Link>
      </div>
    </form>
  );
}
