"use client";

import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { IconArrowLeft } from "@tabler/icons-react";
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
  renovavel?: string;
  valorContratual?: string;
  saldoEstimado?: string;
  percExecutado?: string;
  reajusteDisp?: string;
  tpGarantia?: string;
  valorGarantia?: string;
  vigGarantia?: string;
  adtRecomendado?: string;
  nvAlerta?: string;
  obs?: string;
};

type ContratoFormProps = {
  mode: "create" | "edit";
  title: string;
  description: ReactNode;
  backHref: string;
  references: ContratoFilterReferences;
  action: ComponentPropsWithoutRef<"form">["action"];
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
  initialValues = {},
  hiddenFields,
  canViewValues = true,
  canEditValues = true,
}: ContratoFormProps) {
  const isCreate = mode === "create";

  return (
    <PageContainer
      data-slot="contrato-form"
      className="min-w-0 overflow-x-clip"
    >
      <Link
        href={backHref}
        className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-amber-800"
      >
        <IconArrowLeft aria-hidden="true" size={18} /> Contratos
      </Link>
      <header>
        <h1 className="text-2xl font-semibold text-[#19191a]">{title}</h1>
        <p className="mt-1 text-sm text-slate-500">{description}</p>
        <p className="mt-3 text-sm text-slate-600">
          Campos marcados com * são obrigatórios.
        </p>
      </header>
      <form action={action} className="min-w-0 space-y-5">
        {hiddenFields}
        <FormSection
          title="Identificação"
          gridClassName="sm:grid-cols-2 lg:grid-cols-3"
        >
          <TextField
            name={isCreate ? "codigo" : undefined}
            label="Código"
            defaultValue={initialValues.codigo}
            required={isCreate}
            disabled={!isCreate}
          />
          <TextField
            name="nomeFantasia"
            label="Nome fantasia"
            defaultValue={initialValues.nomeFantasia}
            required
          />
          <TextField
            name="contrato"
            label="Contrato formal"
            defaultValue={initialValues.contrato}
            required
            className="sm:col-span-2 lg:col-span-1"
          />
          <SelectField
            name="clienteId"
            label="Cliente"
            required
            defaultValue={initialValues.clienteId}
            options={references.clientes.map(({ id, nome }) => ({
              value: id,
              label: nome,
            }))}
          />
          <ComboboxField
            name="estadoId"
            label="Estado"
            required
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
            required
            defaultValue={initialValues.situacao ?? "ATIVO"}
            options={situacaoOptions}
          />
        </FormSection>

        <FormSection title="Responsáveis">
          <SelectField
            name="gestorId"
            label="Gestor"
            required
            defaultValue={initialValues.gestorId}
            options={references.gestores.map(({ id, nome }) => ({
              value: id,
              label: nome,
            }))}
          />
          <SelectField
            name="diretorId"
            label="Diretor"
            required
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
            label="Data de início"
            defaultValue={initialValues.dtInicioCont}
            required
          />
          <DatePicker
            name="dtEncExec"
            label="Encerramento da execução"
            defaultValue={initialValues.dtEncExec}
            required
          />
          <DatePicker
            name="dtEncVigCont"
            label="Encerramento da vigência"
            defaultValue={initialValues.dtEncVigCont}
            required
          />
          <BooleanField
            name="renovavel"
            label="Renovável"
            defaultValue={initialValues.renovavel}
          />
        </FormSection>

        <FormSection title="Informações financeiras">
          {canViewValues ? (
            <>
              <CurrencyInput
                name="valorContratual"
                label="Valor contratual"
                defaultValue={initialValues.valorContratual}
                required={isCreate || canEditValues}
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
            <p className="text-sm text-slate-500 sm:col-span-2">
              Você não possui permissão para visualizar valores financeiros.
            </p>
          )}
          <BooleanField
            name="reajusteDisp"
            label="Reajuste disponível"
            defaultValue={initialValues.reajusteDisp}
          />
        </FormSection>

        <FormSection title="Garantia">
          <TextField
            name="tpGarantia"
            label="Tipo de garantia"
            defaultValue={initialValues.tpGarantia}
          />
          {canViewValues ? (
            <CurrencyInput
              name="valorGarantia"
              label="Valor da garantia"
              defaultValue={initialValues.valorGarantia}
              disabled={!canEditValues}
            />
          ) : null}
          <DatePicker
            name="vigGarantia"
            label="Vigência da garantia"
            defaultValue={initialValues.vigGarantia}
          />
        </FormSection>

        <FormSection title="Outras informações">
          <BooleanField
            name="adtRecomendado"
            label="Aditivo recomendado"
            defaultValue={initialValues.adtRecomendado}
          />
          <NumberField
            name="nvAlerta"
            label="Nível de alerta"
            defaultValue={initialValues.nvAlerta}
            min="1"
            max="5"
            step="1"
          />
          <label className="grid min-w-0 gap-2 text-sm font-semibold text-slate-700 sm:col-span-2">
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
            className="inline-flex h-11 items-center px-5 text-sm font-semibold text-slate-600"
          >
            Cancelar
          </Link>
          <SubmitButton mode={mode} />
        </div>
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
    <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="font-semibold text-[#19191a]">{title}</h2>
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
  "h-11 min-w-0 rounded-xl border border-slate-300 bg-white px-3 font-normal outline-none focus:border-amber-600 focus:ring-4 focus:ring-amber-500/15 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-600";

function TextField({
  name,
  label,
  defaultValue,
  required,
  disabled,
  className,
}: {
  name?: string;
  label: string;
  defaultValue?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <label
      className={`grid min-w-0 gap-2 text-sm font-semibold text-slate-700 ${className ?? ""}`}
    >
      <FieldLabel label={label} required={required} />
      <input
        name={name}
        aria-label={label}
        defaultValue={defaultValue}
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
    <label className="grid min-w-0 gap-2 text-sm font-semibold text-slate-700">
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
    <div className="relative grid min-w-0 gap-2 text-sm font-semibold text-slate-700">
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
    <div className="grid min-w-0 gap-2 text-sm font-semibold text-slate-700">
      <FieldLabel label={label} required={required} />
      <Combobox
        name={name}
        options={options}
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

function SubmitButton({ mode }: { mode: "create" | "edit" }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="h-11 min-w-40 cursor-pointer rounded-xl bg-amber-400 px-5 text-sm font-bold text-slate-950 hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-60"
    >
      {pending
        ? "Salvando..."
        : mode === "create"
          ? "Salvar contrato"
          : "Salvar alterações"}
    </button>
  );
}
