"use client";
import { LoadingLabel } from "@/components/ui/loading-indicator";
import { useAccessContext } from "@/modules/auth/incorporacao/incorporacao.client";
import { CONTEXTO_ACESSO } from "@/modules/auth/incorporacao/incorporacao";

import { useMemo, useState, useTransition, type FormEvent } from "react";
import {
  IconAdjustmentsHorizontal,
  IconClock,
  IconHelpCircle,
  IconInfoCircle,
  IconKey,
  IconLayoutDashboard,
  IconShieldLock,
  IconBell,
} from "@tabler/icons-react";
import { useQueryClient } from "@tanstack/react-query";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { AuditoriaPolicyForm } from "./auditoria-policy-form";

export type ConfiguracaoPageItem = ConfiguracaoDefinition & {
  valorAtual: ConfiguracaoValor;
  sobrescrita: boolean;
  versao: number | null;
  editavel: boolean;
};

export type ConfiguracoesPageData = { items: ConfiguracaoPageItem[] };

type CategoryId =
  | "audit"
  | "overview"
  | "temporary-password"
  | "session"
  | "password-policy"
  | "notifications"
  | "general";

const CATEGORY_META = {
  audit: {
    title: "Auditoria",
    description: "Política de retenção",
    eyebrow: "CONFIGURAÇÕES",
    detail:
      "Configure o prazo e o alcance da retenção dos registros administrativos.",
    icon: IconClock,
  },
  notifications: {
    title: "Notificações",
    description: "Eventos e destinatários",
    eyebrow: "CONFIGURAÇÕES",
    detail:
      "Consulte os avisos obrigatórios e configure os destinatários dos alertas de RH.",
    icon: IconBell,
  },
  overview: {
    title: "Visão geral",
    description: "Resumo e status da segurança",
    eyebrow: "SEGURANÇA",
    detail: "Consulte as políticas oficiais que protegem o acesso ao sistema.",
    icon: IconLayoutDashboard,
  },
  "temporary-password": {
    title: "Senha temporária",
    description: "Validade e tentativas",
    eyebrow: "SEGURANÇA",
    detail:
      "Defina as regras usadas na emissão e no uso de senhas temporárias.",
    icon: IconKey,
  },
  session: {
    title: "Sessão",
    description: "Timeout e duração da sessão",
    eyebrow: "SEGURANÇA",
    detail:
      "Defina os limites de tempo de inatividade e a duração máxima das sessões de usuários no sistema.",
    icon: IconClock,
  },
  "password-policy": {
    title: "Política de senha",
    description: "Requisitos e complexidade",
    eyebrow: "SEGURANÇA",
    detail: "Defina os requisitos para criação ou alteração de novas senhas.",
    icon: IconShieldLock,
  },
  general: {
    title: "Outras configurações",
    description: "Parâmetros gerais",
    eyebrow: "CONFIGURAÇÕES",
    detail: "Consulte e altere os demais parâmetros oficiais do sistema.",
    icon: IconAdjustmentsHorizontal,
  },
} as const;

export function ConfiguracoesPageContent({ items }: ConfiguracoesPageData) {
  const groupedItems = useMemo(() => groupItems(items), [items]);
  const categoryIds = useMemo(
    () =>
      (
        [
          "temporary-password",
          "session",
          "password-policy",
          "notifications",
          "audit",
          "general",
        ] as const
      ).filter((category) => groupedItems[category].length > 0),
    [groupedItems],
  );
  const [activeCategory, setActiveCategory] = useState<CategoryId>(() =>
    initialCategory(groupedItems),
  );
  const [helpVisible, setHelpVisible] = useState(false);
  const visibleCategory =
    activeCategory === "overview" || groupedItems[activeCategory].length > 0
      ? activeCategory
      : initialCategory(groupedItems);

  return (
    <PageContainer>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Configurações
          </h1>
          <p className="mt-1 text-sm text-muted">
            Gerencie as configurações do sistema.
          </p>
        </div>
        <button
          type="button"
          aria-expanded={helpVisible}
          aria-controls="configuracoes-ajuda"
          onClick={() => setHelpVisible((visible) => !visible)}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-surface px-4 text-sm font-medium text-secondary outline-none transition-colors hover:border-border-strong hover:text-foreground focus-visible:ring-4 focus-visible:ring-focus/25"
        >
          <IconHelpCircle aria-hidden="true" size={19} stroke={1.8} />
          Ajuda
        </button>
      </header>

      {helpVisible ? (
        <p
          id="configuracoes-ajuda"
          className="rounded-xl border border-border bg-surface-muted px-4 py-3 text-sm leading-6 text-secondary"
        >
          Selecione uma categoria, altere os valores permitidos e confirme as
          mudanças críticas antes de salvar. O momento de aplicação aparece no
          topo de cada categoria.
        </p>
      ) : null}

      {items.length === 0 ? (
        <section className="rounded-2xl border border-border bg-surface px-5 py-16 text-center">
          <h2 className="font-semibold text-foreground">
            Nenhuma configuração disponível
          </h2>
          <p className="mt-2 text-sm text-muted">
            Os módulos ainda não publicaram parâmetros no catálogo oficial.
          </p>
        </section>
      ) : (
        <div className="grid min-w-0 gap-5 lg:grid-cols-[17rem_minmax(0,1fr)]">
          <nav
            aria-label="Categorias de configuração"
            className="self-start rounded-2xl border border-border bg-surface p-2 lg:sticky lg:top-6"
          >
            <div className="grid gap-1 sm:grid-cols-2 lg:grid-cols-1">
              <CategoryButton
                category="overview"
                active={visibleCategory === "overview"}
                onSelect={setActiveCategory}
              />
              {categoryIds.map((category) => (
                <CategoryButton
                  key={category}
                  category={category}
                  active={visibleCategory === category}
                  onSelect={setActiveCategory}
                />
              ))}
            </div>
          </nav>

          {visibleCategory === "overview" ? (
            <OverviewPanel
              groupedItems={groupedItems}
              categories={categoryIds}
              onSelect={setActiveCategory}
            />
          ) : visibleCategory === "audit" ? (
            <AuditoriaPolicyForm items={groupedItems.audit} />
          ) : (
            <CategoryPanel
              key={categoryPanelKey(
                visibleCategory,
                groupedItems[visibleCategory],
              )}
              category={visibleCategory}
              items={groupedItems[visibleCategory]}
            />
          )}
        </div>
      )}
    </PageContainer>
  );
}

function CategoryButton({
  category,
  active,
  onSelect,
}: {
  category: CategoryId;
  active: boolean;
  onSelect(category: CategoryId): void;
}) {
  const meta = CATEGORY_META[category];
  const Icon = meta.icon;
  return (
    <button
      type="button"
      aria-label={`${meta.title} — ${meta.description}`}
      aria-current={active ? "page" : undefined}
      onClick={() => onSelect(category)}
      className={`group flex min-h-16 w-full items-center gap-3 rounded-xl border-l-4 px-3 py-3 text-left outline-none transition-colors focus-visible:ring-4 focus-visible:ring-focus/25 ${
        active
          ? "border-accent bg-accent/10 text-accent"
          : "border-transparent text-secondary hover:bg-surface-muted hover:text-foreground"
      }`}
    >
      <Icon aria-hidden="true" className="shrink-0" size={23} stroke={1.8} />
      <span className="min-w-0">
        <span className="block text-sm font-semibold">{meta.title}</span>
        <span
          className={`mt-0.5 block text-xs leading-5 ${active ? "text-accent" : "text-muted"}`}
        >
          {meta.description}
        </span>
      </span>
    </button>
  );
}

function OverviewPanel({
  groupedItems,
  categories,
  onSelect,
}: {
  groupedItems: ReturnType<typeof groupItems>;
  categories: readonly Exclude<CategoryId, "overview">[];
  onSelect(category: CategoryId): void;
}) {
  const allItems = categories.flatMap((category) => groupedItems[category]);
  const editableCount = allItems.filter((item) => item.editavel).length;

  return (
    <section className="min-w-0 rounded-2xl border border-border bg-surface p-5 sm:p-7">
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">
        Segurança
      </p>
      <h2 className="mt-2 text-2xl font-semibold text-foreground">
        Visão geral
      </h2>
      <p className="mt-2 max-w-3xl text-sm leading-6 text-secondary">
        O sistema possui {allItems.length} políticas publicadas; {editableCount}{" "}
        podem ser alteradas com suas permissões atuais.
      </p>

      <div className="mt-7 grid gap-4 xl:grid-cols-2">
        {categories.map((category) => {
          const meta = CATEGORY_META[category];
          const Icon = meta.icon;
          return (
            <button
              key={category}
              type="button"
              onClick={() => onSelect(category)}
              className="flex min-h-28 items-start gap-4 rounded-2xl border border-border bg-surface-muted p-5 text-left outline-none transition-colors hover:border-border-strong focus-visible:ring-4 focus-visible:ring-focus/25"
            >
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent">
                <Icon aria-hidden="true" size={23} stroke={1.8} />
              </span>
              <span>
                <span className="block font-semibold text-foreground">
                  {meta.title}
                </span>
                <span className="mt-1 block text-sm leading-6 text-secondary">
                  {meta.detail}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function CategoryPanel({
  category,
  items,
}: {
  category: Exclude<CategoryId, "overview">;
  items: ConfiguracaoPageItem[];
}) {
  const accessContext = useAccessContext();
  const queryClient = useQueryClient();
  const meta = CATEGORY_META[category];
  const [values, setValues] = useState<Record<string, string>>(() =>
    itemValues(items),
  );
  const [savedValues, setSavedValues] = useState<Record<string, string>>(() =>
    itemValues(items),
  );
  const [confirmed, setConfirmed] = useState(false);
  const [state, setState] = useState<ConfiguracaoActionState>({
    status: "INICIAL",
  });
  const [pending, startTransition] = useTransition();

  const dirtyItems = items.filter(
    (item) => values[item.chave] !== savedValues[item.chave],
  );
  const requiresConfirmation = dirtyItems.some((item) => item.alteracaoCritica);
  const canSave =
    dirtyItems.length > 0 &&
    dirtyItems.every((item) => item.editavel) &&
    (!requiresConfirmation || confirmed) &&
    !pending;

  function resetChanges() {
    setValues(savedValues);
    setConfirmed(false);
    setState({ status: "INICIAL" });
  }

  function submitChanges(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSave) return;

    startTransition(async () => {
      const itemsToSubmit = orderSessionChanges(
        dirtyItems,
        values,
        savedValues,
      );

      for (const item of itemsToSubmit) {
        const formData = new FormData();
        if (accessContext) formData.set(CONTEXTO_ACESSO, accessContext);
        formData.set("chave", item.chave);
        formData.set("versao", item.versao === null ? "" : String(item.versao));
        formData.set("valor", serializedValue(item.tipo, values[item.chave]));
        if (confirmed) formData.set("confirmacao", "on");

        const result = await updateConfiguracaoAction(
          { status: "INICIAL" },
          formData,
        );
        if (result.status === "ERRO") {
          setState(result);
          void queryClient.invalidateQueries({
            queryKey: configuracoesQueryKeys.all,
          });
          return;
        }
      }

      setSavedValues(values);
      setConfirmed(false);
      setState({
        status: "SUCESSO",
        mensagem: "Configurações atualizadas com sucesso.",
      });
      void queryClient.invalidateQueries({
        queryKey: configuracoesQueryKeys.all,
      });
    });
  }

  return (
    <section className="min-w-0 rounded-2xl border border-border bg-surface p-5 sm:p-7">
      <div className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
        <div className="max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">
            {meta.eyebrow}
          </p>
          <h2 className="mt-2 text-2xl font-semibold text-foreground">
            {meta.title}
          </h2>
          <p className="mt-2 text-sm leading-6 text-secondary">{meta.detail}</p>
        </div>
        <ApplicationCallout items={items} />
      </div>

      {category === "notifications" ? (
        <div className="mt-6 overflow-x-auto">
          <table
            aria-label="Eventos obrigatórios"
            className="w-full text-left text-sm"
          >
            <thead>
              <tr>
                <th className="p-3">Evento obrigatório</th>
                <th className="p-3">Canais e destinatários</th>
                <th className="p-3">Avaliação</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-t border-border">
                <td className="p-3">
                  Recuperação do acesso do Admin realizada
                </td>
                <td className="p-3">
                  ERP e e-mail do próprio Admin, sem credenciais.
                </td>
                <td className="p-3">
                  Pendência após falha definitiva de envio.
                </td>
              </tr>
              <tr className="border-t border-border">
                <td className="p-3">Vínculo encerrado com usuário ativo</td>
                <td className="p-3">Admin no ERP e lista de e-mails abaixo.</td>
                <td className="p-3">
                  Pendência para avaliar o acesso, sem inativação automática;
                  também após falha definitiva de envio.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      ) : null}
      <form onSubmit={submitChanges} className="mt-7">
        <div className="space-y-4">
          {items.map((item) => (
            <SettingField
              key={item.chave}
              item={item}
              value={values[item.chave] ?? ""}
              disabled={!item.editavel || pending}
              onChange={(value) => {
                setValues((current) => ({
                  ...current,
                  [item.chave]: value,
                }));
                setState({ status: "INICIAL" });
              }}
            />
          ))}
        </div>

        <CategoryNote category={category} />

        {requiresConfirmation ? (
          <label className="mt-5 flex items-start gap-3 rounded-xl border border-accent/35 bg-accent/5 px-4 py-3 text-sm leading-6 text-secondary">
            <input
              className="mt-1 size-4 shrink-0 accent-accent"
              type="checkbox"
              name="confirmacao"
              checked={confirmed}
              onChange={(event) => setConfirmed(event.target.checked)}
              required
              disabled={pending}
            />
            <span>
              Confirmo esta alteração crítica e compreendo seu momento de
              aplicação.
            </span>
          </label>
        ) : null}

        {state.status !== "INICIAL" ? (
          <p
            role="status"
            className={`mt-4 text-sm ${
              state.status === "ERRO"
                ? "text-danger-foreground"
                : "text-success-foreground"
            }`}
          >
            {state.mensagem}
            {state.status === "ERRO" ? (
              <> Código de rastreamento: {state.correlationId}.</>
            ) : null}
          </p>
        ) : null}

        <div className="mt-6 flex flex-wrap items-center justify-end gap-3 border-t border-border pt-5">
          <button
            type="button"
            onClick={resetChanges}
            disabled={dirtyItems.length === 0 || pending}
            className="min-h-11 rounded-xl border border-border-strong px-5 text-sm font-semibold text-secondary outline-none transition-colors hover:bg-surface-muted hover:text-foreground focus-visible:ring-4 focus-visible:ring-focus/25 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={!canSave}
            className="min-h-11 rounded-xl bg-accent px-5 text-sm font-semibold text-accent-contrast outline-none transition-opacity hover:opacity-90 focus-visible:ring-4 focus-visible:ring-focus/30 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {pending ? <LoadingLabel>Salvando...</LoadingLabel> : "Salvar alterações"}
          </button>
        </div>
      </form>
    </section>
  );
}

function orderSessionChanges(
  dirtyItems: ConfiguracaoPageItem[],
  values: Record<string, string>,
  savedValues: Record<string, string>,
) {
  const timeoutKey = "admin.seguranca.sessao.timeout_inatividade_minutos";
  const durationKey = "admin.seguranca.sessao.duracao_maxima_horas";
  const timeout = dirtyItems.find((item) => item.chave === timeoutKey);
  const duration = dirtyItems.find((item) => item.chave === durationKey);

  if (!timeout || !duration) return dirtyItems;

  const durationIncreased =
    Number(values[durationKey]) > Number(savedValues[durationKey]);
  const first = durationIncreased ? duration : timeout;
  const second = durationIncreased ? timeout : duration;
  const sessionKeys = new Set([timeoutKey, durationKey]);

  return [
    ...dirtyItems.filter((item) => !sessionKeys.has(item.chave)),
    first,
    second,
  ];
}

function SettingField({
  item,
  value,
  disabled,
  onChange,
}: {
  item: ConfiguracaoPageItem;
  value: string;
  disabled: boolean;
  onChange(value: string): void;
}) {
  const unit = itemUnit(item);

  return (
    <article className="rounded-2xl border border-border bg-background/20 p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold text-foreground">{item.nome}</h3>
          <p className="mt-1 text-sm leading-6 text-secondary">
            {item.descricao}
          </p>
        </div>
        <span className="rounded-full bg-surface-muted px-2.5 py-1 text-xs text-muted">
          {item.sobrescrita ? `Versão ${item.versao}` : "Valor padrão"}
        </span>
      </div>

      <div className="mt-5">
        <ConfigurationInput
          item={item}
          value={value}
          unit={unit}
          onChange={onChange}
          disabled={disabled}
        />
      </div>

      {!item.editavel ? (
        <p className="mt-3 text-xs text-muted">
          Você não possui permissão para alterar este parâmetro.
        </p>
      ) : null}
    </article>
  );
}

function ConfigurationInput({
  item,
  value,
  unit,
  onChange,
  disabled,
}: {
  item: ConfiguracaoPageItem;
  value: string;
  unit: string;
  onChange(value: string): void;
  disabled: boolean;
}) {
  const inputClassName =
    "h-12 w-full rounded-xl border border-border-strong bg-surface px-3 text-sm text-foreground outline-none focus:border-focus focus:ring-4 focus:ring-focus/25 disabled:opacity-60";

  if (
    item.tipo === "STRING" &&
    item.validacao?.formato === "EMAILS_CORPORATIVOS"
  ) {
    return (
      <textarea
        aria-label={item.nome}
        className={`${inputClassName} min-h-32 py-3`}
        rows={4}
        maxLength={item.validacao.tamanhoMaximo}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
      />
    );
  }

  if (item.tipo === "INTEGER") {
    const minimum = item.validacao?.minimo;
    const maximum = item.validacao?.maximo;
    return (
      <div className="grid min-w-0 gap-4 md:grid-cols-[minmax(0,1fr)_15rem] md:items-center">
        <div className="min-w-0">
          {minimum !== undefined && maximum !== undefined ? (
            <>
              <input
                aria-label={`Ajustar ${item.nome}`}
                className="h-11 w-full cursor-pointer accent-accent disabled:cursor-not-allowed"
                type="range"
                min={minimum}
                max={maximum}
                value={value}
                onChange={(event) => onChange(event.target.value)}
                disabled={disabled}
              />
              <div className="mt-1 flex justify-between text-xs text-muted">
                <span>
                  {minimum} {unit}
                </span>
                <span>
                  {maximum} {unit}
                </span>
              </div>
            </>
          ) : null}
        </div>
        <label className="block">
          <span className="sr-only">{item.nome}</span>
          <span className="flex items-center gap-3">
            <input
              aria-label={item.nome}
              className={inputClassName}
              type="number"
              min={minimum}
              max={maximum}
              required
              value={value}
              onChange={(event) => onChange(event.target.value)}
              disabled={disabled}
            />
            <span className="min-w-16 text-sm text-secondary">{unit}</span>
          </span>
          {minimum !== undefined && maximum !== undefined ? (
            <span className="mt-2 block text-xs text-muted">
              Valor entre {minimum} e {maximum} {unit}.
            </span>
          ) : null}
          <span className="mt-1 block text-xs text-muted">
            Padrão: {formatValue(item.valorPadrao)}
          </span>
        </label>
      </div>
    );
  }

  if (item.tipo === "ENUM") {
    return (
      <div className="max-w-xl">
        <Select value={value} onValueChange={onChange} disabled={disabled}>
          <SelectTrigger aria-label={item.nome} className="h-12">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {item.validacao.opcoes.map((option) => (
              <SelectItem key={option.valor} value={option.valor}>
                {option.rotulo}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <span className="mt-2 block text-xs text-muted">
          Padrão: {formatValue(item.valorPadrao)}
        </span>
      </div>
    );
  }

  if (item.tipo === "BOOLEAN") {
    return (
      <Select value={value} onValueChange={onChange} disabled={disabled}>
        <SelectTrigger aria-label={item.nome}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="true">Ativado</SelectItem>
          <SelectItem value="false">Desativado</SelectItem>
        </SelectContent>
      </Select>
    );
  }

  return (
    <label className="block max-w-xl">
      <span className="sr-only">{item.nome}</span>
      <input
        aria-label={item.nome}
        className={inputClassName}
        type={item.tipo === "DATE" ? "date" : "text"}
        inputMode={item.tipo === "DECIMAL" ? "decimal" : undefined}
        min={item.tipo === "DATE" ? item.validacao?.minimo : undefined}
        max={item.tipo === "DATE" ? item.validacao?.maximo : undefined}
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
    </label>
  );
}

function ApplicationCallout({ items }: { items: ConfiguracaoPageItem[] }) {
  const applications = [...new Set(items.map((item) => item.aplicacao))];
  const title =
    applications.length === 1
      ? applicationLabel(applications[0])
      : "Aplicação por política";
  const description =
    applications.length === 1
      ? applicationDescription(applications[0])
      : "Cada alteração respeita o momento indicado em sua política.";

  return (
    <aside className="flex max-w-sm items-start gap-3 rounded-xl border border-accent/35 bg-accent/5 px-4 py-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent">
        <IconClock aria-hidden="true" size={22} stroke={1.8} />
      </span>
      <div>
        <p className="text-sm font-semibold text-accent">{title}</p>
        <p className="mt-1 text-xs leading-5 text-secondary">{description}</p>
      </div>
    </aside>
  );
}

function CategoryNote({
  category,
}: {
  category: Exclude<CategoryId, "overview">;
}) {
  const copy = {
    audit: {
      title: "Política de retenção",
      description: "A expiração é calculada na leitura, preservando os registros.",
    },
    notifications: {
      title: "Os canais obrigatórios permanecem ativos",
      description:
        "A lista vale apenas para novas ocorrências. Se estiver vazia, o Admin continua recebendo o aviso no ERP e a pendência para avaliar o acesso; a ocorrência registra a falta dos e-mails.",
    },
    session: {
      title: "Sessões existentes mantêm a política original",
      description:
        "As alterações realizadas aqui se aplicam apenas às novas sessões. Usuários conectados continuam com os limites definidos no início da sessão.",
    },
    "temporary-password": {
      title: "O momento de aplicação varia por política",
      description:
        "A validade vale para novas emissões; o limite de tentativas também alcança senhas temporárias que já estão ativas.",
    },
    "password-policy": {
      title: "Senhas existentes permanecem válidas",
      description:
        "Os novos requisitos serão exigidos na próxima criação ou alteração de senha.",
    },
    general: {
      title: "Confira o momento de aplicação",
      description:
        "Cada parâmetro segue a regra publicada pelo módulo responsável.",
    },
  }[category];

  return (
    <aside className="mt-5 flex items-start gap-3 rounded-xl border border-border bg-surface-muted px-4 py-4">
      <IconInfoCircle
        aria-hidden="true"
        className="mt-0.5 shrink-0 text-info-foreground"
        size={21}
        stroke={1.8}
      />
      <div>
        <p className="text-sm font-semibold text-foreground">{copy.title}</p>
        <p className="mt-1 text-sm leading-6 text-secondary">
          {copy.description}
        </p>
      </div>
    </aside>
  );
}

function groupItems(items: ConfiguracaoPageItem[]) {
  const groups: Record<
    Exclude<CategoryId, "overview">,
    ConfiguracaoPageItem[]
  > = {
    "temporary-password": [],
    session: [],
    "password-policy": [],
    notifications: [],
    audit: [],
    general: [],
  };
  for (const item of items) groups[categoryFor(item.chave)].push(item);
  return groups;
}

function categoryFor(key: string): Exclude<CategoryId, "overview"> {
  if (key.startsWith("admin.auditoria.")) return "audit";
  if (key.startsWith("admin.notificacoes.")) return "notifications";
  if (key.includes(".senha_temporaria.")) return "temporary-password";
  if (key.includes(".sessao.")) return "session";
  if (key.includes(".senha.")) return "password-policy";
  return "general";
}

function initialCategory(groups: ReturnType<typeof groupItems>): CategoryId {
  if (groups.session.length > 0) return "session";
  if (groups["temporary-password"].length > 0) return "temporary-password";
  if (groups["password-policy"].length > 0) return "password-policy";
  if (groups.general.length > 0) return "general";
  if (groups.notifications.length > 0) return "notifications";
  if (groups.audit.length > 0) return "audit";
  return "overview";
}

function itemValues(items: ConfiguracaoPageItem[]) {
  return Object.fromEntries(
    items.map((item) => [item.chave, String(item.valorAtual)]),
  );
}

function categoryPanelKey(
  category: Exclude<CategoryId, "overview">,
  items: ConfiguracaoPageItem[],
) {
  return `${category}:${items
    .map((item) => `${item.chave}:${item.versao}:${String(item.valorAtual)}`)
    .join("|")}`;
}

function itemUnit(item: ConfiguracaoPageItem) {
  if (item.chave.endsWith("_minutos")) return "min";
  if (item.chave.endsWith("_horas")) return "horas";
  if (item.chave.includes("tamanho_minimo")) return "caracteres";
  if (item.chave.includes("tentativas")) return "tentativas";
  return "unidades";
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
    NA_LEITURA: "Na leitura dos registros",
    IMEDIATA: "Aplicação imediata",
    PROXIMA_OPERACAO: "Próxima operação",
    PROXIMA_AUTENTICACAO: "Próxima autenticação",
    NOVA_SESSAO: "Nova sessão",
    PROXIMA_ALTERACAO_SENHA: "Próxima alteração de senha",
  }[value];
}

function applicationDescription(value: ConfiguracaoDefinition["aplicacao"]) {
  return {
    NA_LEITURA:
      "A expiração é calculada na leitura; os registros permanecem disponíveis.",
    IMEDIATA: "A mudança passa a valer assim que for salva.",
    PROXIMA_OPERACAO: "A mudança vale a partir da próxima operação.",
    PROXIMA_AUTENTICACAO: "A mudança vale na próxima autenticação.",
    NOVA_SESSAO: "A mudança se aplica apenas às novas sessões.",
    PROXIMA_ALTERACAO_SENHA:
      "A mudança vale na próxima criação ou alteração de senha.",
  }[value];
}
