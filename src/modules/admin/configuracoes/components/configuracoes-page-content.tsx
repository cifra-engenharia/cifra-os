"use client";

import { useActionState, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";

import { PageContainer } from "@/core/layout/page-container";

import {
  updateConfiguracaoAction,
  type ConfiguracaoActionState,
} from "../configuracoes.actions";
import type {
  ConfiguracaoDefinition,
  ConfiguracaoValor,
} from "../configuracoes.catalog";
import { configuracoesQueryKeys } from "../configuracoes.queries";

export type ConfiguracaoPageItem = ConfiguracaoDefinition & {
  valorAtual: ConfiguracaoValor;
  sobrescrita: boolean;
  versao: number | null;
  editavel: boolean;
};

export type ConfiguracoesPageData = { items: ConfiguracaoPageItem[] };

export function ConfiguracoesPageContent({ items }: ConfiguracoesPageData) {
  return (
    <PageContainer>
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Configurações
        </h1>
        <p className="mt-1 text-sm text-muted">
          Consulte e altere parâmetros oficiais dos módulos do sistema.
        </p>
      </header>
      {items.length === 0 ? (
        <section className="mt-6 rounded-2xl border border-border bg-surface px-5 py-16 text-center">
          <h2 className="font-semibold text-foreground">
            Nenhuma configuração disponível
          </h2>
          <p className="mt-2 text-sm text-muted">
            Os módulos ainda não publicaram parâmetros no catálogo oficial.
          </p>
        </section>
      ) : (
        <div className="mt-6 grid gap-4 xl:grid-cols-2">
          {items.map((item) => (
            <ConfiguracaoCard key={item.chave} item={item} />
          ))}
        </div>
      )}
    </PageContainer>
  );
}

const initialState: ConfiguracaoActionState = { status: "INICIAL" };

function ConfiguracaoCard({ item }: { item: ConfiguracaoPageItem }) {
  const queryClient = useQueryClient();
  const [state, action, pending] = useActionState(
    updateConfiguracaoAction,
    initialState,
  );
  const [rawValue, setRawValue] = useState(String(item.valorAtual));

  useEffect(() => {
    if (state.status === "SUCESSO") {
      void queryClient.invalidateQueries({
        queryKey: configuracoesQueryKeys.all,
      });
    }
  }, [queryClient, state.status]);

  return (
    <article className="rounded-2xl border border-border bg-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">
            {item.modulo} · {applicationLabel(item.aplicacao)}
          </p>
          <h2 className="mt-1 font-semibold text-foreground">{item.nome}</h2>
          <p className="mt-1 text-sm leading-6 text-secondary">
            {item.descricao}
          </p>
        </div>
        <span className="rounded-full bg-surface-muted px-2.5 py-1 text-xs text-muted">
          {item.sobrescrita ? `Versão ${item.versao}` : "Valor padrão"}
        </span>
      </div>

      <form action={action} className="mt-5">
        <input type="hidden" name="chave" value={item.chave} />
        <input type="hidden" name="versao" value={item.versao ?? ""} />
        <input
          type="hidden"
          name="valor"
          value={serializedValue(item.tipo, rawValue)}
        />
        <label className="block">
          <span className="text-sm font-medium text-secondary">
            Valor atual
          </span>
          <ConfigurationInput
            item={item}
            value={rawValue}
            onChange={setRawValue}
            disabled={!item.editavel || pending}
          />
        </label>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-muted">
            Padrão: {formatValue(item.valorPadrao)}
          </p>
          <button
            type="submit"
            disabled={!item.editavel || pending}
            className="h-10 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-contrast disabled:cursor-not-allowed disabled:opacity-50"
          >
            {pending ? "Salvando..." : "Salvar"}
          </button>
        </div>
        {!item.editavel ? (
          <p className="mt-3 text-xs text-muted">
            Você não possui permissão para alterar este parâmetro.
          </p>
        ) : null}
        {state.status !== "INICIAL" ? (
          <p
            role="status"
            className={`mt-3 text-sm ${state.status === "ERRO" ? "text-danger-foreground" : "text-success-foreground"}`}
          >
            {state.mensagem}
          </p>
        ) : null}
      </form>
    </article>
  );
}

function ConfigurationInput({
  item,
  value,
  onChange,
  disabled,
}: {
  item: ConfiguracaoPageItem;
  value: string;
  onChange(value: string): void;
  disabled: boolean;
}) {
  const className =
    "mt-2 h-11 w-full rounded-xl border border-border-strong bg-surface px-3 text-sm text-secondary outline-none focus:border-focus focus:ring-4 focus:ring-focus/25 disabled:opacity-60";
  if (item.tipo === "BOOLEAN") {
    return (
      <select
        aria-label={item.nome}
        className={className}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
      >
        <option value="true">Ativado</option>
        <option value="false">Desativado</option>
      </select>
    );
  }
  if (item.tipo === "ENUM") {
    return (
      <select
        aria-label={item.nome}
        className={className}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
      >
        {item.validacao.opcoes.map((option) => (
          <option key={option.valor} value={option.valor}>
            {option.rotulo}
          </option>
        ))}
      </select>
    );
  }
  return (
    <input
      aria-label={item.nome}
      className={className}
      type={
        item.tipo === "INTEGER"
          ? "number"
          : item.tipo === "DATE"
            ? "date"
            : "text"
      }
      inputMode={item.tipo === "DECIMAL" ? "decimal" : undefined}
      min={
        item.tipo === "INTEGER" || item.tipo === "DATE"
          ? item.validacao?.minimo
          : undefined
      }
      max={
        item.tipo === "INTEGER" || item.tipo === "DATE"
          ? item.validacao?.maximo
          : undefined
      }
      minLength={
        item.tipo === "STRING" ? item.validacao?.tamanhoMinimo : undefined
      }
      maxLength={
        item.tipo === "STRING" ? item.validacao?.tamanhoMaximo : undefined
      }
      required={
        item.tipo !== "STRING" ||
        (item.validacao?.tamanhoMinimo !== undefined &&
          item.validacao.tamanhoMinimo > 0)
      }
      value={value}
      onChange={(event) => onChange(event.target.value)}
      disabled={disabled}
    />
  );
}

function serializedValue(tipo: ConfiguracaoDefinition["tipo"], value: string) {
  if (tipo === "BOOLEAN") return value;
  if (tipo === "INTEGER") return JSON.stringify(Number(value));
  return JSON.stringify(value);
}

function formatValue(value: ConfiguracaoValor) {
  if (typeof value === "boolean") return value ? "Ativado" : "Desativado";
  return String(value);
}

function applicationLabel(value: ConfiguracaoDefinition["aplicacao"]) {
  return {
    IMEDIATA: "Aplicação imediata",
    PROXIMA_OPERACAO: "Próxima operação",
    PROXIMA_AUTENTICACAO: "Próxima autenticação",
    NOVA_SESSAO: "Nova sessão",
    PROXIMA_ALTERACAO_SENHA: "Próxima alteração de senha",
  }[value];
}
