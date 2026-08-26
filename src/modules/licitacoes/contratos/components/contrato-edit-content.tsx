"use client";

import { useActionState, useEffect } from "react";
import { useFormStatus } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PageContainer } from "@/core/layout/page-container";
import { toast } from "@/components/ui/toast";
import { INITIAL_CONTRATO_ACTION_STATE } from "../contratos.action-state";
import { updateContratoAction } from "../contratos.actions";
import type { ContratoEditData } from "../contratos.queries";

export function ContratoEditContent({
  contrato,
  references,
  canViewValues,
  canEditValues,
}: ContratoEditData) {
  const router = useRouter();
  const [state, action] = useActionState(
    updateContratoAction,
    INITIAL_CONTRATO_ACTION_STATE,
  );
  useEffect(() => {
    if (state.status === "ERRO") toast.error(state.mensagem);
    if (state.status === "SUCESSO") {
      toast.success(state.mensagem);
      router.push(`/licitacoes/contratos/${state.contratoId}`);
      router.refresh();
    }
  }, [router, state]);
  const date = (value: string) => value.slice(0, 10);
  return (
    <PageContainer>
      <Link
        href={`/licitacoes/contratos/${contrato.id}`}
        className="text-sm font-semibold text-slate-600"
      >
        ← Contrato
      </Link>
      <header>
        <h1 className="mt-5 text-2xl font-semibold text-[#19191a]">
          Editar contrato
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          O código <strong>{contrato.codigo}</strong> não pode ser alterado
          neste fluxo.
        </p>
      </header>
      <form action={action} className="mt-6 space-y-5">
        <input type="hidden" name="id" value={contrato.id} />
        <input type="hidden" name="versao" value={contrato.versao} />
        <Section title="Identificação">
          <Text
            name="nomeFantasia"
            label="Nome fantasia"
            value={contrato.nomeFantasia}
            required
          />
          <Text
            name="contrato"
            label="Contrato formal"
            value={contrato.contrato}
            required
          />
          <Choice
            name="clienteId"
            label="Cliente"
            value={contrato.cliente.id}
            options={references.clientes}
          />
          <Choice
            name="estadoId"
            label="Estado"
            value={contrato.estado.id}
            options={references.estados.map((x) => ({
              id: x.id,
              nome: `${x.uf} — ${x.nome}`,
            }))}
          />
          <Choice
            name="situacao"
            label="Situação"
            value={contrato.situacao}
            options={[
              { id: "ATIVO", nome: "Ativo" },
              { id: "SUSPENSO", nome: "Suspenso" },
              { id: "ENCERRADO", nome: "Encerrado" },
              { id: "RESCINDIDO", nome: "Rescindido" },
            ]}
          />
        </Section>
        <Section title="Responsáveis">
          <Choice
            name="gestorId"
            label="Gestor"
            value={contrato.gestor.id}
            options={references.gestores}
          />
          <Choice
            name="diretorId"
            label="Diretor"
            value={contrato.diretor.id}
            options={references.diretores}
          />
        </Section>
        <Section title="Prazos e vigência">
          <Text
            name="dtInicioCont"
            label="Data de início"
            value={date(contrato.dtInicioCont)}
            type="date"
            required
          />
          <Text
            name="dtEncExec"
            label="Encerramento da execução"
            value={date(contrato.dtEncExec)}
            type="date"
            required
          />
          <Text
            name="dtEncVigCont"
            label="Encerramento da vigência"
            value={date(contrato.dtEncVigCont)}
            type="date"
            required
          />
          <Choice
            name="renovavel"
            label="Renovável"
            value={
              contrato.renovavel === null ? "" : String(contrato.renovavel)
            }
            options={boolOptions}
          />
        </Section>
        <Section title="Informações financeiras">
          {canViewValues ? (
            <>
              <Text
                name="valorContratual"
                label="Valor contratual"
                value={contrato.valorContratual ?? ""}
                type="number"
                disabled={!canEditValues}
              />
              <Text
                name="saldoEstimado"
                label="Saldo estimado"
                value={contrato.saldoEstimado ?? ""}
                type="number"
                disabled={!canEditValues}
              />
              <Text
                name="percExecutado"
                label="Percentual executado"
                value={contrato.percExecutado ?? ""}
                type="number"
                disabled={!canEditValues}
              />
            </>
          ) : (
            <p className="text-sm text-slate-500">
              Você não possui permissão para visualizar valores financeiros.
            </p>
          )}
          <Choice
            name="reajusteDisp"
            label="Reajuste disponível"
            value={
              contrato.reajusteDisp === null
                ? ""
                : String(contrato.reajusteDisp)
            }
            options={boolOptions}
          />
        </Section>
        <Section title="Garantia">
          <Text
            name="tpGarantia"
            label="Tipo de garantia"
            value={contrato.tpGarantia ?? ""}
          />
          {canViewValues ? (
            <Text
              name="valorGarantia"
              label="Valor da garantia"
              value={contrato.valorGarantia ?? ""}
              type="number"
              disabled={!canEditValues}
            />
          ) : null}
          <Text
            name="vigGarantia"
            label="Vigência da garantia"
            value={contrato.vigGarantia ? date(contrato.vigGarantia) : ""}
            type="date"
          />
        </Section>
        <Section title="Outras informações">
          <Choice
            name="adtRecomendado"
            label="Aditivo recomendado"
            value={
              contrato.adtRecomendado === null
                ? ""
                : String(contrato.adtRecomendado)
            }
            options={boolOptions}
          />
          <Text
            name="nvAlerta"
            label="Nível de alerta"
            value={contrato.nvAlerta?.toString() ?? ""}
            type="number"
          />
          <label className="grid gap-2 text-sm font-semibold text-slate-700 sm:col-span-2">
            Observações
            <textarea
              name="obs"
              defaultValue={contrato.obs ?? ""}
              rows={4}
              className="rounded-xl border border-slate-300 p-3 font-normal"
            />
          </label>
        </Section>
        <div className="flex justify-end gap-3">
          <Link
            href={`/licitacoes/contratos/${contrato.id}`}
            className="px-5 py-3 text-sm font-semibold text-slate-600"
          >
            Cancelar
          </Link>
          <Submit />
        </div>
      </form>
    </PageContainer>
  );
}
const boolOptions = [
  { id: "", nome: "Não informado" },
  { id: "true", nome: "Sim" },
  { id: "false", nome: "Não" },
];
function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="font-semibold text-[#19191a]">{title}</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">{children}</div>
    </section>
  );
}
function Text({
  name,
  label,
  value,
  type = "text",
  required,
  disabled,
}: {
  name: string;
  label: string;
  value: string;
  type?: string;
  required?: boolean;
  disabled?: boolean;
}) {
  return (
    <label className="grid gap-2 text-sm font-semibold text-slate-700">
      {label}
      <input
        name={name}
        defaultValue={value}
        type={type}
        required={required}
        disabled={disabled}
        step={type === "number" ? "0.01" : undefined}
        className="h-11 rounded-xl border border-slate-300 px-3 font-normal disabled:bg-slate-100"
      />
    </label>
  );
}
function Choice({
  name,
  label,
  value,
  options,
}: {
  name: string;
  label: string;
  value: string;
  options: Array<{ id: string; nome: string }>;
}) {
  return (
    <div className="grid gap-2 text-sm font-semibold text-slate-700">
      <span>{label}</span>
      <Select name={name} defaultValue={value || undefined}>
        <SelectTrigger aria-label={label}>
          <SelectValue placeholder="Selecione" />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem
              key={option.id || "empty"}
              value={option.id || "__EMPTY__"}
            >
              {option.nome}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
function Submit() {
  const { pending } = useFormStatus();
  return (
    <button
      disabled={pending}
      className="rounded-xl bg-amber-400 px-5 py-3 text-sm font-bold"
    >
      {pending ? "Salvando..." : "Salvar alterações"}
    </button>
  );
}
