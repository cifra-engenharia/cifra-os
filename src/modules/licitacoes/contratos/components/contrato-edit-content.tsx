"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";

import { toast } from "@/components/ui/toast";

import { INITIAL_CONTRATO_ACTION_STATE } from "../contratos.action-state";
import { updateContratoAction } from "../contratos.actions";
import type { ContratoEditData } from "../contratos.queries";
import { ContratoForm, type ContratoFormValues } from "./contrato-form";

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

  const initialValues: ContratoFormValues = {
    codigo: contrato.codigo,
    nomeFantasia: contrato.nomeFantasia,
    contrato: contrato.contrato,
    clienteId: contrato.cliente.id,
    estadoId: contrato.estado.id,
    situacao: contrato.situacao,
    gestorId: contrato.gestor.id,
    diretorId: contrato.diretor.id,
    dtInicioCont: dateOnly(contrato.dtInicioCont),
    dtEncExec: dateOnly(contrato.dtEncExec),
    dtEncVigCont: dateOnly(contrato.dtEncVigCont),
    renovavel: booleanValue(contrato.renovavel),
    valorContratual: contrato.valorContratual ?? "",
    saldoEstimado: contrato.saldoEstimado ?? "",
    percExecutado: contrato.percExecutado ?? "",
    reajusteDisp: booleanValue(contrato.reajusteDisp),
    tpGarantia: contrato.tpGarantia ?? "",
    valorGarantia: contrato.valorGarantia ?? "",
    vigGarantia: contrato.vigGarantia ? dateOnly(contrato.vigGarantia) : "",
    adtRecomendado: booleanValue(contrato.adtRecomendado),
    nvAlerta: contrato.nvAlerta?.toString() ?? "",
    obs: contrato.obs ?? "",
  };

  return (
    <ContratoForm
      mode="edit"
      title="Editar contrato"
      description={
        <>
          O código <strong>{contrato.codigo}</strong> não pode ser alterado
          neste fluxo.
        </>
      }
      backHref={`/licitacoes/contratos/${contrato.id}`}
      references={references}
      action={action}
      initialValues={initialValues}
      canViewValues={canViewValues}
      canEditValues={canEditValues}
      hiddenFields={
        <>
          <input type="hidden" name="id" value={contrato.id} />
          <input type="hidden" name="versao" value={contrato.versao} />
        </>
      }
    />
  );
}

function dateOnly(value: string) {
  return value.slice(0, 10);
}

function booleanValue(value: boolean | null) {
  return value === null ? "" : String(value);
}
