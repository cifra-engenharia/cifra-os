"use client";

import { useActionState, useEffect } from "react";
import { IconAlertTriangle, IconArrowLeft } from "@tabler/icons-react";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { toast } from "@/components/ui/toast";
import { PageContainer } from "@/core/layout/page-container";

import { VigenciaDrawer } from "../../vigencia/components/vigencia-drawer";
import { INITIAL_CONTRATO_ACTION_STATE } from "../contratos.action-state";
import { createContratoAction } from "../contratos.actions";
import {
  contratoQueryKeys,
  type ContratoCreationData,
} from "../contratos.queries";
import { ContratoForm } from "./contrato-form";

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

function ContratoCreateForm({
  references,
}: Pick<ContratoCreationData, "references">) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [state, action] = useActionState(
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
    />
  );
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
      <Link
        href="/licitacoes/contratos"
        className="inline-flex items-center gap-2 text-sm font-semibold text-secondary hover:text-accent-foreground"
      >
        <IconArrowLeft aria-hidden="true" size={18} /> Contratos
      </Link>
      <section
        role="alert"
        className="mx-auto max-w-2xl rounded-2xl border border-accent-border bg-accent-soft p-6 text-accent-foreground"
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
