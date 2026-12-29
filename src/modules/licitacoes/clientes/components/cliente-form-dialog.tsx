"use client";

import { LoadingLabel } from "@/components/ui/loading-indicator";
import { fetchWithAccessContext } from "@/modules/auth/incorporacao/fetch-with-access-context";

import { AccessContextField } from "@/modules/auth/incorporacao/incorporacao.client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";

import { IconX } from "@tabler/icons-react";
import { useQueryClient } from "@tanstack/react-query";

import { toast } from "@/components/ui/toast";
import { QueryRequestError } from "@/core/query/query-request";

import { INITIAL_CLIENTE_ACTION_STATE } from "../clientes.action-state";
import { createClienteAction, updateClienteAction } from "../clientes.actions";
import { clienteQueryKeys } from "../clientes.queries";
import { formatCnpj, isValidCnpj, normalizeCnpj } from "../cnpj";

type CnpjResult = {
  cnpj: string;
  razaoSocial: string;
  situacaoCadastral: string;
};
type Lookup =
  | { status: "idle" | "loading" }
  | { status: "error"; message: string }
  | { status: "success"; data: CnpjResult };

export type EditableCliente = {
  id: string;
  nome: string;
  cnpj: string | null;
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
  const [fields, setFields] = useState({
    cnpj: formatCnpj(cliente?.cnpj ?? ""),
    nome: cliente?.nome ?? "",
    autoName: null as string | null,
  });
  const [lookup, setLookup] = useState<Lookup>({ status: "idle" });
  const [retry, setRetry] = useState(0);
  const requestVersion = useRef(0);
  const cnpj = normalizeCnpj(fields.cnpj);
  const invalidCnpj = fields.cnpj !== "" && !isValidCnpj(fields.cnpj);

  useEffect(() => {
    if (!isValidCnpj(cnpj)) return;
    const version = ++requestVersion.current;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLookup({ status: "loading" });
      try {
        const response = await fetchWithAccessContext(
          `/api/licitacoes/clientes/cnpj?cnpj=${encodeURIComponent(cnpj)}`,
          {
            signal: controller.signal,
            credentials: "same-origin",
            headers: { Accept: "application/json" },
          },
        );
        const body = await response.json();
        if (!response.ok)
          throw new QueryRequestError(
            typeof body?.mensagem === "string"
              ? body.mensagem
              : "Consulta indisponível. Tente novamente.",
            response.status,
          );
        if (controller.signal.aborted || version !== requestVersion.current)
          return;
        const data = body as CnpjResult;
        setLookup({ status: "success", data });
        setFields((current) =>
          current.nome === "" || current.nome === current.autoName
            ? { ...current, nome: data.razaoSocial, autoName: data.razaoSocial }
            : current,
        );
      } catch (error) {
        if (controller.signal.aborted || version !== requestVersion.current)
          return;
        setLookup({
          status: "error",
          message:
            error instanceof QueryRequestError
              ? error.message
              : "Consulta indisponível. Tente novamente.",
        });
      }
    }, 500);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [cnpj, retry]);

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
        onKeyDown={(event) => {
          if (event.key === "Escape" && !event.defaultPrevented) onClose();
        }}
        aria-modal="true"
        aria-labelledby="cliente-dialog-title"
        className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl border border-border bg-surface p-6 shadow-2xl shadow-slate-950/20"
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
          <AccessContextField />
          {cliente ? (
            <>
              <input type="hidden" name="id" value={cliente.id} />
              <input type="hidden" name="versao" value={cliente.versao} />
            </>
          ) : null}
          <div className="grid gap-2">
            <label className="grid gap-2 text-sm font-semibold text-secondary">
              CNPJ
              <input
                name="cnpj"
                required={!cliente}
                autoFocus
                autoCapitalize="characters"
                spellCheck={false}
                maxLength={18}
                value={fields.cnpj}
                aria-invalid={invalidCnpj}
                aria-describedby="cliente-cnpj-feedback"
                onChange={(event) => {
                  const value = formatCnpj(event.target.value);
                  event.target.setCustomValidity(
                    value && !isValidCnpj(value)
                      ? "Informe um CNPJ válido."
                      : "",
                  );
                  if (normalizeCnpj(value) === cnpj) {
                    setFields((current) => ({ ...current, cnpj: value }));
                    return;
                  }
                  requestVersion.current++;
                  setLookup({ status: "idle" });
                  setFields((current) => ({
                    cnpj: value,
                    nome:
                      current.autoName !== null &&
                      current.nome === current.autoName
                        ? ""
                        : current.nome,
                    autoName: null,
                  }));
                }}
                className="h-11 rounded-xl border border-border-strong px-3 text-foreground outline-none focus:border-focus focus:ring-4 focus:ring-focus/25"
              />
            </label>
            <div
              id="cliente-cnpj-feedback"
              role="status"
              aria-live="polite"
              className="text-sm text-secondary"
            >
              {invalidCnpj ? (
                <p>Informe um CNPJ válido, com os dígitos verificadores.</p>
              ) : null}
              {lookup.status === "loading" ? (
                <LoadingLabel>Consultando CNPJ...</LoadingLabel>
              ) : null}
              {lookup.status === "error" ? (
                <div className="grid gap-2">
                  <p>{lookup.message}</p>
                  <button
                    type="button"
                    className="w-fit cursor-pointer font-semibold underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                    onClick={() => setRetry((value) => value + 1)}
                  >
                    Tentar novamente
                  </button>
                </div>
              ) : null}
              {lookup.status === "success" ? (
                <div className="grid gap-2 rounded-xl border border-border bg-surface-strong p-3">
                  <p className="font-semibold">{lookup.data.razaoSocial}</p>
                  <p className="flex flex-wrap items-center gap-2">
                    Situação cadastral na Receita:{" "}
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${lookup.data.situacaoCadastral.trim().toUpperCase() === "ATIVA" ? "bg-success-soft text-success-foreground" : "bg-danger-soft text-danger-foreground"}`}
                    >
                      <span
                        aria-hidden="true"
                        className="size-1.5 shrink-0 rounded-full bg-current"
                      />
                      {lookup.data.situacaoCadastral}
                    </span>
                  </p>
                  <button
                    type="button"
                    className="w-fit cursor-pointer font-semibold underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                    onClick={() =>
                      setFields((current) => ({
                        ...current,
                        nome: lookup.data.razaoSocial,
                        autoName: lookup.data.razaoSocial,
                      }))
                    }
                  >
                    Usar razão social
                  </button>
                </div>
              ) : null}
            </div>
          </div>
          <label className="grid gap-2 text-sm font-semibold text-secondary">
            Nome
            <input
              name="nome"
              required
              maxLength={200}
              value={fields.nome}
              onChange={(event) =>
                setFields((current) => ({
                  ...current,
                  nome: event.target.value,
                }))
              }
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
      {pending ? <LoadingLabel>Salvando...</LoadingLabel> : label}
    </button>
  );
}
