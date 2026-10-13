"use client";

import { useActionState, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";

import { toast } from "@/components/ui/toast";

import { INITIAL_CONTRATO_ACTION_STATE } from "../contratos.action-state";
import { createContratoAction } from "../contratos.actions";
import {
  contratoQueryKeys,
  type ContratoCreationData,
} from "../contratos.queries";
import { ContratoForm } from "./contrato-form";

export function ContratoCreateContent({ references }: ContratoCreationData) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [state, action, isPending] = useActionState(
    createContratoAction,
    INITIAL_CONTRATO_ACTION_STATE,
  );

  useEffect(() => {
    if (state.status === "ERRO") toast.error(state.mensagem);
    if (state.status === "SUCESSO") {
      toast.success(state.mensagem);
      void queryClient.invalidateQueries({ queryKey: contratoQueryKeys.all });
      router.push("/licitacoes/contratos");
    }
  }, [queryClient, router, state]);

  return (
    <ContratoForm
      mode="create"
      title="Novo contrato"
      description="Cadastre as informações formais, operacionais, financeiras e de vigência."
      backHref="/licitacoes/contratos"
      references={references}
      action={action}
      actionState={state}
      isPending={isPending}
    />
  );
}
