"use client";

import { useActionState, useEffect } from "react";
import { useFormStatus } from "react-dom";
import { IconAlertTriangle, IconArrowLeft } from "@tabler/icons-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Combobox } from "@/components/ui/combobox";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PageContainer } from "@/core/layout/page-container";
import { toast } from "@/components/ui/toast";
import { VigenciaDrawer } from "../../vigencia/components/vigencia-drawer";
import { INITIAL_CONTRATO_ACTION_STATE } from "../contratos.action-state";
import { createContratoAction } from "../contratos.actions";
import type { ContratoCreationData } from "../contratos.queries";

export function ContratoCreateContent({
  references,
  vigenciaConfiguration,
  canConfigureVigencia,
}: ContratoCreationData) {
  if (vigenciaConfiguration.status !== "VALIDA") {
    return (
      <ConfigurationBlock
        canConfigure={canConfigureVigencia}
        problems={vigenciaConfiguration.problemas}
      />
    );
  }
  return <ContratoCreateForm references={references} />;
}

function ConfigurationBlock({
  canConfigure,
  problems,
}: {
  canConfigure: boolean;
  problems: string[];
}) {
  return (
    <PageContainer>
      <BackLink />
      <section
        role="alert"
        className="mx-auto max-w-2xl rounded-2xl border border-amber-200 bg-amber-50 p-6 text-amber-950"
      >
        <IconAlertTriangle aria-hidden="true" size={28} />
        <h1 className="mt-4 text-xl font-semibold">
          Configuração de vigência necessária
        </h1>
        <p className="mt-2 text-sm">
          A criação de Contratos fica bloqueada até existir uma configuração
          global válida.
        </p>
        {problems.length > 0 ? (
          <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">
            {problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        ) : null}
        <div className="mt-5">
          {canConfigure ? (
            <VigenciaDrawer />
          ) : (
            <p className="font-semibold">
              Você não possui permissão para configurar as faixas. Procure um
              Gestor de Licitações.
            </p>
          )}
        </div>
      </section>
    </PageContainer>
  );
}

function ContratoCreateForm({
  references,
}: Pick<ContratoCreationData, "references">) {
  const router = useRouter();
  const [state, action] = useActionState(
    createContratoAction,
    INITIAL_CONTRATO_ACTION_STATE,
  );
  useEffect(() => {
    if (state.status === "ERRO") toast.error(state.mensagem);
    if (state.status === "SUCESSO") {
      toast.success(state.mensagem);
      router.push(`/licitacoes/contratos/${state.contratoId}`);
    }
  }, [router, state]);

  return (
    <PageContainer>
      <BackLink />
      <header>
        <h1 className="text-2xl font-semibold text-[#19191a]">Novo contrato</h1>
        <p className="mt-1 text-sm text-slate-500">
          Cadastre as informações formais, operacionais, financeiras e de
          vigência.
        </p>
      </header>
      <form action={action} className="space-y-5">
        <FormSection
          title="Identificação"
          gridClassName="sm:grid-cols-2 lg:grid-cols-3"
        >
          <TextField name="codigo" label="Código" required />
          <TextField name="nomeFantasia" label="Nome fantasia" required />
          <TextField
            name="contrato"
            label="Contrato formal"
            required
            className="sm:col-span-2 lg:col-span-1"
          />
          <SelectField
            name="clienteId"
            label="Cliente"
            required
            options={references.clientes.map(({ id, nome }) => ({
              value: id,
              label: nome,
            }))}
          />
          <ComboboxField
            name="estadoId"
            label="Estado"
            required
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
            defaultValue="ATIVO"
            options={[
              { value: "ATIVO", label: "Ativo" },
              { value: "SUSPENSO", label: "Suspenso" },
              { value: "ENCERRADO", label: "Encerrado" },
              { value: "RESCINDIDO", label: "Rescindido" },
            ]}
          />
        </FormSection>
        <FormSection title="Responsáveis">
          <SelectField
            name="gestorId"
            label="Gestor"
            required
            options={references.gestores.map(({ id, nome }) => ({
              value: id,
              label: nome,
            }))}
          />
          <SelectField
            name="diretorId"
            label="Diretor"
            required
            options={references.diretores.map(({ id, nome }) => ({
              value: id,
              label: nome,
            }))}
          />
        </FormSection>
        <FormSection title="Prazos e vigência">
          <DatePicker name="dtInicioCont" label="Data de início" required />
          <DatePicker
            name="dtEncExec"
            label="Encerramento da execução"
            required
          />
          <DatePicker
            name="dtEncVigCont"
            label="Encerramento da vigência"
            required
          />
          <BooleanField name="renovavel" label="Renovável" />
        </FormSection>
        <FormSection title="Informações financeiras">
          <NumberField
            name="valorContratual"
            label="Valor contratual"
            required
          />
          <NumberField name="saldoEstimado" label="Saldo estimado" />
          <NumberField
            name="percExecutado"
            label="Percentual executado"
            max="100"
          />
          <BooleanField name="reajusteDisp" label="Reajuste disponível" />
        </FormSection>
        <FormSection title="Garantia">
          <TextField name="tpGarantia" label="Tipo de garantia" />
          <NumberField name="valorGarantia" label="Valor da garantia" />
          <DatePicker name="vigGarantia" label="Vigência da garantia" />
        </FormSection>
        <FormSection title="Outras informações">
          <BooleanField name="adtRecomendado" label="Aditivo recomendado" />
          <NumberField
            name="nvAlerta"
            label="Nível de alerta"
            min="1"
            max="5"
            step="1"
          />
          <label className="grid gap-2 text-sm font-semibold text-slate-700 sm:col-span-2">
            Observações
            <textarea
              name="obs"
              rows={4}
              className="rounded-xl border border-slate-300 p-3 font-normal outline-none focus:border-amber-600 focus:ring-4 focus:ring-amber-500/15"
            />
          </label>
        </FormSection>
        <div className="flex justify-end gap-3">
          <Link
            href="/licitacoes/contratos"
            className="inline-flex h-11 items-center px-5 text-sm font-semibold text-slate-600"
          >
            Cancelar
          </Link>
          <SubmitButton />
        </div>
      </form>
    </PageContainer>
  );
}

function BackLink() {
  return (
    <Link
      href="/licitacoes/contratos"
      className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-amber-800"
    >
      <IconArrowLeft aria-hidden="true" size={18} /> Contratos
    </Link>
  );
}
function FormSection({
  title,
  children,
  gridClassName = "sm:grid-cols-2",
}: {
  title: string;
  children: React.ReactNode;
  gridClassName?: string;
}) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="font-semibold text-[#19191a]">{title}</h2>
      <div className={`mt-4 grid gap-4 ${gridClassName}`}>{children}</div>
    </section>
  );
}
const inputClass =
  "h-11 rounded-xl border border-slate-300 bg-white px-3 font-normal outline-none focus:border-amber-600 focus:ring-4 focus:ring-amber-500/15";
function TextField({
  name,
  label,
  required,
  className,
}: {
  name: string;
  label: string;
  required?: boolean;
  className?: string;
}) {
  return (
    <label
      className={`grid gap-2 text-sm font-semibold text-slate-700 ${className ?? ""}`}
    >
      {label}
      <input name={name} required={required} className={inputClass} />
    </label>
  );
}
function NumberField({
  name,
  label,
  required,
  min = "0",
  max,
  step = "0.01",
}: {
  name: string;
  label: string;
  required?: boolean;
  min?: string;
  max?: string;
  step?: string;
}) {
  return (
    <label className="grid gap-2 text-sm font-semibold text-slate-700">
      {label}
      <input
        type="number"
        name={name}
        required={required}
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
  defaultValue = "",
}: {
  name: string;
  label: string;
  options: Array<{ value: string; label: string }>;
  required?: boolean;
  defaultValue?: string;
}) {
  return (
    <div className="grid gap-2 text-sm font-semibold text-slate-700">
      <span>{label}</span>
      <Select
        name={name}
        required={required}
        defaultValue={defaultValue || undefined}
      >
        <SelectTrigger aria-label={label}>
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
}: {
  name: string;
  label: string;
  options: Array<{ value: string; label: string; keywords?: string[] }>;
  required?: boolean;
}) {
  return (
    <div className="grid gap-2 text-sm font-semibold text-slate-700">
      <span>{label}</span>
      <Combobox
        name={name}
        options={options}
        placeholder="Selecione"
        searchPlaceholder="Buscar por UF ou nome..."
        emptyMessage="Nenhum Estado encontrado."
        ariaLabel={label}
        required={required}
      />
    </div>
  );
}
function BooleanField({ name, label }: { name: string; label: string }) {
  return (
    <SelectField
      name={name}
      label={label}
      options={[
        { value: "true", label: "Sim" },
        { value: "false", label: "Não" },
      ]}
    />
  );
}
function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="h-11 min-w-40 rounded-xl bg-amber-400 px-5 text-sm font-bold text-slate-950 hover:bg-amber-300 disabled:opacity-60"
    >
      {pending ? "Salvando..." : "Salvar contrato"}
    </button>
  );
}
