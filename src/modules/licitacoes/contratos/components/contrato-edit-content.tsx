"use client";

import { useActionState, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";

import { toast } from "@/components/ui/toast";

import { INITIAL_CONTRATO_ACTION_STATE } from "../contratos.action-state";
import { updateContratoAction } from "../contratos.actions";
import { contratoQueryKeys, type ContratoEditData } from "../contratos.queries";
import { ContratoForm, type ContratoFormValues } from "./contrato-form";

export function ContratoEditContent({
  contrato,
  references,
  canViewValues,
  canEditValues,
}: ContratoEditData) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [state, action, isPending] = useActionState(
    updateContratoAction,
    INITIAL_CONTRATO_ACTION_STATE,
  );

  useEffect(() => {
    if (state.status === "ERRO") toast.error(state.mensagem);
    if (state.status === "SUCESSO") {
      toast.success(state.mensagem);
      queryClient.removeQueries({
        queryKey: contratoQueryKeys.edit(state.contratoId),
        exact: true,
      });
      void queryClient.invalidateQueries({ queryKey: contratoQueryKeys.all });
      router.push(`/licitacoes/contratos/${state.contratoId}`);
      router.refresh();
    }
  }, [queryClient, router, state]);

  const initialValues: ContratoFormValues = {
    codigo: contrato.codigo ?? "",
    nomeFantasia: contrato.nomeFantasia ?? "",
    contrato: contrato.contrato ?? "",
    clienteId: contrato.cliente?.id ?? "",
    estadoId: contrato.estado?.id ?? "",
    situacao: contrato.situacao,
    gestorId: contrato.gestor?.id ?? "",
    diretorId: contrato.diretor?.id ?? "",
    dtInicioCont: dateOnly(contrato.dtInicioCont),
    dtEncExec: dateOnly(contrato.dtEncExec),
    dtEncVigCont: dateOnly(contrato.dtEncVigCont),
    dtInicioVigCont: dateOnly(contrato.dtInicioVigCont),
    valorContratual: contrato.valorContratual ?? "",
    saldoEstimado: contrato.saldoEstimado ?? "",
    percExecutado: contrato.percExecutado ?? "",
    reajusteDisp: booleanValue(contrato.reajusteDisp),
    garantias: contrato.garantias.map((item) => ({
      id: item.id,
      tpGarantia: item.tpGarantia ?? "",
      valorGarantia: item.valorGarantia ?? "",
      vigGarantia: dateOnly(item.vigGarantia),
    })),
    adtRecomendado: booleanValue(contrato.adtRecomendado),
    obs: contrato.obs ?? "",
  };

  return (
    <ContratoForm
      mode="edit"
      title="Editar contrato"
      description="Complete ou atualize os dados do contrato."
      backHref={`/licitacoes/contratos/${contrato.id}`}
      references={references}
      action={action}
      actionState={state}
      isPending={isPending}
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

function dateOnly(value: string | null) {
  return value?.slice(0, 10) ?? "";
}

function booleanValue(value: boolean | null) {
  return value === null ? "" : String(value);
}
