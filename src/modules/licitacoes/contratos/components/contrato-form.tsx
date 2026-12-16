"use client";

import { LoadingLabel } from "@/components/ui/loading-indicator";
import { AccessContextField } from "@/modules/auth/incorporacao/incorporacao.client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { IconArrowLeft, IconPlus, IconTrash } from "@tabler/icons-react";
import Link from "next/link";

import { Combobox } from "@/components/ui/combobox";
import { CurrencyInput } from "@/components/ui/currency-input";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PageContainer } from "@/core/layout/page-container";

import type { ContratoFilterReferences } from "../contratos.queries";
import type { ContratoActionState } from "../contratos.action-state";

type GarantiaFormValue = {
  id?: string;
  tpGarantia?: string;
  valorGarantia?: string;
  vigGarantia?: string;
};

export type ContratoFormValues = {
  codigo?: string;
  nomeFantasia?: string;
  contrato?: string;
  clienteId?: string;
  estadoId?: string;
  situacao?: string;
  gestorId?: string;
  diretorId?: string;
  dtInicioCont?: string;
  dtEncExec?: string;
  dtEncVigCont?: string;
  dtInicioVigCont?: string;
  valorContratual?: string;
  saldoEstimado?: string;
  percExecutado?: string;
  reajusteDisp?: string;
  garantias?: GarantiaFormValue[];
  adtRecomendado?: string;
  obs?: string;
};

type ContratoFormProps = {
  mode: "create" | "edit";
  title: string;
  description: ReactNode;
  backHref: string;
  references: ContratoFilterReferences;
  action: (data: FormData) => void | Promise<void>;
  actionState?: ContratoActionState;
  isPending?: boolean;
  initialValues?: ContratoFormValues;
  hiddenFields?: ReactNode;
  canViewValues?: boolean;
  canEditValues?: boolean;
};

export function ContratoForm({
  mode,
  title,
  description,
  backHref,
  references,
  action,
  actionState,
  isPending = false,
  initialValues: providedValues = {},
  hiddenFields,
  canViewValues = true,
  canEditValues = true,
}: ContratoFormProps) {
  const [initialValues, setInitialValues] = useState(providedValues);
  const nextKey = useRef(1);
  const [garantias, setGarantias] = useState(() =>
    (providedValues.garantias?.length ? providedValues.garantias : [{}]).map(
      (item, index) => ({
        ...item,
        key: item.id ?? `nova-${index}`,
        removed: false,
      }),
    ),
  );
  const formRef = useRef<HTMLFormElement>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const focusKey = useRef<string | null>(null);
  const activeGarantias = garantias.filter((item) => !item.removed);
  useEffect(() => {
    if (focusKey.current) {
      formRef.current
        ?.querySelector<HTMLElement>(
          `[data-garantia-key="${focusKey.current}"] input:not([type="hidden"])`,
        )
        ?.focus();
      focusKey.current = null;
    }
  }, [garantias]);
  useEffect(() => {
    if (
      actionState?.status === "ERRO" &&
      actionState.garantiaIndex !== undefined
    ) {
      formRef.current
        ?.querySelector<HTMLElement>(
          `[data-garantia-index="${actionState.garantiaIndex}"]`,
        )
        ?.focus();
    }
  }, [actionState]);
  async function submit(data: FormData) {
    const values = Object.fromEntries(data) as Record<string, string>;
    setInitialValues((previous) => ({ ...previous, ...values }));
    const items = activeGarantias.map((item) => {
      const prefix = `garantia-${item.key}-`;
      const result: GarantiaFormValue = {
        ...(item.id ? { id: item.id } : {}),
        tpGarantia: String(data.get(`${prefix}tipo`) ?? ""),
        vigGarantia: String(data.get(`${prefix}vigencia`) ?? ""),
      };
      if (data.has(`${prefix}valor`))
        result.valorGarantia = String(data.get(`${prefix}valor`));
      return result;
    });
    for (const name of [...data.keys()])
      if (name.startsWith("garantia-")) data.delete(name);
    data.set("garantias", JSON.stringify(items));
    await action(data);
  }
  return (
    <PageContainer
      data-slot="contrato-form"
      className="min-w-0 overflow-x-clip"
    >
      <Link
        href={backHref}
        className="inline-flex items-center gap-2 text-sm font-semibold text-secondary hover:text-accent-foreground"
      >
        <IconArrowLeft aria-hidden="true" size={18} /> Contratos
      </Link>
      <header>
        <h1 className="text-2xl font-semibold text-foreground">{title}</h1>
        <p className="mt-1 text-sm text-muted">{description}</p>
      </header>
      <form ref={formRef} action={submit} className="min-w-0 space-y-5">
        <AccessContextField />
        <fieldset disabled={isPending} className="min-w-0 space-y-5">
          {hiddenFields}
          <FormSection
            title="Identificação"
            gridClassName="sm:grid-cols-2 lg:grid-cols-3"
          >
            <TextField
              name="codigo"
              label="Código"
              defaultValue={initialValues.codigo}
            />
            <TextField
              name="nomeFantasia"
              label="Nome fantasia"
              defaultValue={initialValues.nomeFantasia}
            />
            <TextField
              name="contrato"
              label="Objeto"
              defaultValue={initialValues.contrato}
              className="sm:col-span-2 lg:col-span-1"
            />
            <SelectField
              name="clienteId"
              label="Cliente"
              defaultValue={initialValues.clienteId}
              options={references.clientes.map(({ id, nome }) => ({
                value: id,
                label: nome,
              }))}
            />
            <ComboboxField
              name="estadoId"
              label="Estado"
              defaultValue={initialValues.estadoId}
              options={references.estados.map(({ id, uf, nome }) => ({
                value: id,
                label: `${uf} — ${nome}`,
                keywords: [uf, nome],
              }))}
            />
            <SelectField
              name="situacao"
              label="Situação"
              defaultValue={initialValues.situacao ?? "ATIVO"}
              options={situacaoOptions}
            />
          </FormSection>

          <FormSection title="Responsáveis">
            <SelectField
              name="gestorId"
              label="Gestor"
              defaultValue={initialValues.gestorId}
              options={references.gestores.map(({ id, nome }) => ({
                value: id,
                label: nome,
              }))}
            />
            <SelectField
              name="diretorId"
              label="Diretor"
              defaultValue={initialValues.diretorId}
              options={references.diretores.map(({ id, nome }) => ({
                value: id,
                label: nome,
              }))}
            />
          </FormSection>

          <FormSection title="Prazos e vigência">
            <DatePicker
              name="dtInicioCont"
              label="Data Início da Execução"
              defaultValue={initialValues.dtInicioCont}
            />
            <DatePicker
              name="dtEncExec"
              label="Encerramento da execução"
              defaultValue={initialValues.dtEncExec}
            />
            <DatePicker
              name="dtInicioVigCont"
              label="Data Início da Vigência"
              defaultValue={initialValues.dtInicioVigCont}
            />
            <DatePicker
              name="dtEncVigCont"
              label="Encerramento da vigência"
              defaultValue={initialValues.dtEncVigCont}
            />
          </FormSection>

          <FormSection title="Informações financeiras">
            {canViewValues ? (
              <>
                <CurrencyInput
                  name="valorContratual"
                  label="Valor contratual"
                  defaultValue={initialValues.valorContratual}
                  disabled={!canEditValues}
                />
                <CurrencyInput
                  name="saldoEstimado"
                  label="Saldo estimado"
                  defaultValue={initialValues.saldoEstimado}
                  disabled={!canEditValues}
                />
                <NumberField
                  name="percExecutado"
                  label="Percentual executado"
                  defaultValue={initialValues.percExecutado}
                  max="100"
                  disabled={!canEditValues}
                />
              </>
            ) : (
              <p className="text-sm text-muted sm:col-span-2">
                Você não possui permissão para visualizar valores financeiros.
              </p>
            )}
            <BooleanField
              name="reajusteDisp"
              label="Reajuste disponível"
              defaultValue={initialValues.reajusteDisp}
            />
          </FormSection>

          <FormSection title="Garantias" gridClassName="grid-cols-1">
            {garantias.map((item) => {
              const index = activeGarantias.findIndex(
                (active) => active.key === item.key,
              );
              const error =
                actionState?.status === "ERRO" &&
                actionState.garantiaIndex === index
                  ? actionState.mensagem
                  : null;
              const prefix = `garantia-${item.key}-`;
              return (
                <div key={item.key} className="min-w-0">
                  <fieldset
                    hidden={item.removed}
                    disabled={item.removed}
                    data-garantia-key={item.key}
                    data-garantia-index={index}
                    tabIndex={-1}
                    aria-describedby={error ? `${prefix}erro` : undefined}
                    className="min-w-0 rounded-xl border border-border p-4 outline-none focus:ring-4 focus:ring-focus/25"
                  >
                    <legend className="px-1 text-sm font-semibold">
                      Garantia {index + 1}
                    </legend>
                    <div className="grid min-w-0 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                      <TextField
                        name={`${prefix}tipo`}
                        label="Tipo de garantia"
                        value={item.tpGarantia ?? ""}
                        onChange={(tpGarantia) =>
                          setGarantias((previous) =>
                            previous.map((value) =>
                              value.key === item.key
                                ? { ...value, tpGarantia }
                                : value,
                            ),
                          )
                        }
                      />
                      {canViewValues ? (
                        <CurrencyInput
                          name={`${prefix}valor`}
                          label="Valor da garantia"
                          defaultValue={item.valorGarantia}
                          disabled={!canEditValues}
                        />
                      ) : null}
                      <DatePicker
                        name={`${prefix}vigencia`}
                        label="Vigência da garantia"
                        defaultValue={item.vigGarantia}
                      />
                    </div>
                    {error ? (
                      <p
                        id={`${prefix}erro`}
                        role="alert"
                        className="mt-3 text-sm text-danger"
                      >
                        {error}
                      </p>
                    ) : null}
                    <button
                      type="button"
                      disabled={Boolean(item.id) && !canEditValues}
                      className="mt-3 inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl bg-danger-soft px-4 text-sm font-semibold text-danger-foreground outline-none transition-colors enabled:hover:bg-danger/15 focus-visible:ring-4 focus-visible:ring-focus/25 disabled:cursor-not-allowed disabled:opacity-50"
                      aria-label={`Remover garantia ${index + 1}`}
                      onClick={() => {
                        setGarantias((previous) =>
                          previous.map((value) =>
                            value.key === item.key
                              ? { ...value, removed: true }
                              : value,
                          ),
                        );
                        addRef.current?.focus();
                      }}
                    >
                      Remover garantia
                      <IconTrash aria-hidden="true" size={18} />
                    </button>
                  </fieldset>
                  {item.removed ? (
                    <div
                      role="status"
                      className="flex flex-wrap items-center gap-3 text-sm text-muted"
                    >
                      Garantia removida antes de salvar.
                      <button
                        type="button"
                        className="min-h-11 font-semibold text-secondary"
                        onClick={() => {
                          focusKey.current = item.key;
                          setGarantias((previous) =>
                            previous.map((value) =>
                              value.key === item.key
                                ? { ...value, removed: false }
                                : value,
                            ),
                          );
                        }}
                      >
                        Desfazer
                      </button>
                    </div>
                  ) : null}
                </div>
              );
            })}
            <button
              ref={addRef}
              type="button"
              className="inline-flex min-h-11 cursor-pointer items-center gap-2 justify-self-end rounded-xl bg-accent px-4 text-sm font-semibold text-accent-contrast outline-none transition-colors enabled:hover:bg-accent-hover focus-visible:ring-4 focus-visible:ring-focus/25 disabled:cursor-not-allowed disabled:opacity-50"
              onClick={() => {
                const key = `nova-${Math.max(nextKey.current++, garantias.length)}`;
                focusKey.current = key;
                setGarantias((previous) => [
                  ...previous,
                  { key, removed: false },
                ]);
              }}
            >
              Adicionar garantia
              <IconPlus aria-hidden="true" size={18} />
            </button>
          </FormSection>

          <FormSection title="Outras informações">
            <div className="min-w-0 sm:col-span-2">
              <BooleanField
                name="adtRecomendado"
                label="Aditivo recomendado"
                defaultValue={initialValues.adtRecomendado}
              />
            </div>
            <label className="grid min-w-0 gap-2 text-sm font-semibold text-secondary sm:col-span-2">
              <span>Observações</span>
              <textarea
                name="obs"
                aria-label="Observações"
                defaultValue={initialValues.obs}
                rows={4}
                className={`${inputClass} h-auto min-h-28 w-full resize-y py-3`}
              />
            </label>
          </FormSection>

          <div className="flex flex-wrap justify-end gap-3">
            <Link
              href={backHref}
              className="inline-flex h-11 items-center px-5 text-sm font-semibold text-secondary"
            >
              Cancelar
            </Link>
            <SubmitButton mode={mode} isPending={isPending} />
          </div>
        </fieldset>
      </form>
    </PageContainer>
  );
}

const situacaoOptions = [
  { value: "ATIVO", label: "Ativo" },
  { value: "SUSPENSO", label: "Suspenso" },
  { value: "ENCERRADO", label: "Encerrado" },
  { value: "RESCINDIDO", label: "Rescindido" },
];

function FormSection({
  title,
  children,
  gridClassName = "sm:grid-cols-2",
}: {
  title: string;
  children: ReactNode;
  gridClassName?: string;
}) {
  return (
    <section className="min-w-0 rounded-2xl border border-border bg-surface p-5">
      <h2 className="font-semibold text-foreground">{title}</h2>
      <div className={`mt-4 grid min-w-0 gap-4 [&>*]:min-w-0 ${gridClassName}`}>
        {children}
      </div>
    </section>
  );
}

function FieldLabel({
  label,
  required,
}: {
  label: string;
  required?: boolean;
}) {
  return (
    <span>
      <span>{label}</span>
      {required ? <span aria-hidden="true"> *</span> : null}
    </span>
  );
}

const inputClass =
  "h-11 min-w-0 rounded-xl border border-border-strong bg-surface px-3 font-normal outline-none focus:border-focus focus:ring-4 focus:ring-focus/25 disabled:cursor-not-allowed disabled:bg-surface-strong disabled:text-secondary";

function TextField({
  name,
  label,
  defaultValue,
  required,
  disabled,
  className,
  value,
  onChange,
}: {
  name?: string;
  label: string;
  defaultValue?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  value?: string;
  onChange?: (value: string) => void;
}) {
  return (
    <label
      className={`grid min-w-0 gap-2 text-sm font-semibold text-secondary ${className ?? ""}`}
    >
      <FieldLabel label={label} required={required} />
      <input
        name={name}
        aria-label={label}
        defaultValue={defaultValue}
        value={value}
        onChange={
          onChange ? (event) => onChange(event.currentTarget.value) : undefined
        }
        required={required}
        disabled={disabled}
        className={inputClass}
      />
    </label>
  );
}

function NumberField({
  name,
  label,
  defaultValue,
  required,
  disabled,
  min = "0",
  max,
  step = "0.01",
}: {
  name: string;
  label: string;
  defaultValue?: string;
  required?: boolean;
  disabled?: boolean;
  min?: string;
  max?: string;
  step?: string;
}) {
  return (
    <label className="grid min-w-0 gap-2 text-sm font-semibold text-secondary">
      <FieldLabel label={label} required={required} />
      <input
        type="number"
        name={name}
        aria-label={label}
        defaultValue={defaultValue}
        required={required}
        disabled={disabled}
        min={min}
        max={max}
        step={step}
        className={inputClass}
      />
    </label>
  );
}

function SelectField({
  name,
  label,
  options,
  required,
  defaultValue,
}: {
  name: string;
  label: string;
  options: Array<{ value: string; label: string }>;
  required?: boolean;
  defaultValue?: string;
}) {
  return (
    <div className="relative grid min-w-0 gap-2 text-sm font-semibold text-secondary">
      <FieldLabel label={label} required={required} />
      <Select
        name={name}
        required={required}
        defaultValue={defaultValue || undefined}
      >
        <SelectTrigger aria-label={label} aria-required={required}>
          <SelectValue placeholder="Selecione" />
        </SelectTrigger>
        <SelectContent>
          {name !== "situacao" ? (
            <SelectItem value="__EMPTY__">Não informado</SelectItem>
          ) : null}
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function ComboboxField({
  name,
  label,
  options,
  required,
  defaultValue,
}: {
  name: string;
  label: string;
  options: Array<{ value: string; label: string; keywords?: string[] }>;
  required?: boolean;
  defaultValue?: string;
}) {
  return (
    <div className="grid min-w-0 gap-2 text-sm font-semibold text-secondary">
      <FieldLabel label={label} required={required} />
      <Combobox
        name={name}
        options={[{ value: "", label: "Não informado" }, ...options]}
        defaultValue={defaultValue}
        placeholder="Selecione"
        searchPlaceholder="Buscar por UF ou nome..."
        emptyMessage="Nenhum Estado encontrado."
        ariaLabel={label}
        required={required}
      />
    </div>
  );
}

function BooleanField({
  name,
  label,
  defaultValue,
}: {
  name: string;
  label: string;
  defaultValue?: string;
}) {
  return (
    <SelectField
      name={name}
      label={label}
      defaultValue={defaultValue}
      options={[
        { value: "true", label: "Sim" },
        { value: "false", label: "Não" },
      ]}
    />
  );
}

function SubmitButton({
  mode,
  isPending,
}: {
  mode: "create" | "edit";
  isPending: boolean;
}) {
  const { pending } = useFormStatus();
  const saving = pending || isPending;
  return (
    <button
      type="submit"
      disabled={saving}
      className="h-11 min-w-40 cursor-pointer rounded-xl bg-accent px-5 text-sm font-bold text-accent-contrast hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
    >
      {saving
        ? <LoadingLabel>Salvando...</LoadingLabel>
        : mode === "create"
          ? "Salvar contrato"
          : "Salvar alterações"}
    </button>
  );
}
