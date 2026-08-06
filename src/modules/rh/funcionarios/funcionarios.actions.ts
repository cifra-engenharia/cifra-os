"use server";

import { randomUUID } from "node:crypto";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requirePermission } from "@/modules/auth/authorization/authorization.server";

import { FuncionarioError } from "./funcionarios.errors";
import { FUNCIONARIO_PERMISSIONS } from "./funcionarios.permissions";

export type FuncionarioActionState =
  | { status: "INICIAL" }
  | { status: "SUCESSO"; mensagem: string }
  | { status: "ERRO"; mensagem: string };

export const INITIAL_FUNCIONARIO_ACTION_STATE: FuncionarioActionState = {
  status: "INICIAL",
};

export type FuncionarioMutation =
  | "CRIAR"
  | "EDITAR_PESSOA"
  | "EDITAR_VINCULO"
  | "DESLIGAR"
  | "READMITIR"
  | "ALTERAR_LOTACAO";

const permissionByMutation = {
  CRIAR: FUNCIONARIO_PERMISSIONS.criar,
  EDITAR_PESSOA: FUNCIONARIO_PERMISSIONS.editar,
  EDITAR_VINCULO: FUNCIONARIO_PERMISSIONS.editar,
  DESLIGAR: FUNCIONARIO_PERMISSIONS.desligar,
  READMITIR: FUNCIONARIO_PERMISSIONS.readmitir,
  ALTERAR_LOTACAO: FUNCIONARIO_PERMISSIONS.editar,
} as const;

const successMessage = {
  CRIAR: "Funcionário admitido com sucesso.",
  EDITAR_PESSOA: "Dados pessoais atualizados com sucesso.",
  EDITAR_VINCULO: "Dados do vínculo atualizados com sucesso.",
  DESLIGAR: "Desligamento registrado com sucesso.",
  READMITIR: "Readmissão registrada com sucesso.",
  ALTERAR_LOTACAO: "Cargo e centro de custo atualizados com sucesso.",
} as const;

export async function executeFuncionarioMutation(
  mutation: FuncionarioMutation,
  input: unknown,
  dependencies: {
    authorize(permission: string): Promise<{ usuarioId: string }>;
    execute(
      mutation: FuncionarioMutation,
      input: unknown,
      context: { usuarioId: string; requestId: string },
    ): Promise<void>;
    requestIdFactory(): string;
  },
): Promise<FuncionarioActionState> {
  try {
    const user = await dependencies.authorize(permissionByMutation[mutation]);
    await dependencies.execute(mutation, input, {
      usuarioId: user.usuarioId,
      requestId: dependencies.requestIdFactory(),
    });
    return { status: "SUCESSO", mensagem: successMessage[mutation] };
  } catch (error) {
    if (error instanceof FuncionarioError || error instanceof z.ZodError) {
      return {
        status: "ERRO",
        mensagem:
          error instanceof FuncionarioError
            ? error.message
            : (error.issues[0]?.message ?? "Revise os dados informados."),
      };
    }
    return {
      status: "ERRO",
      mensagem: "Não foi possível concluir a operação.",
    };
  }
}

async function runFuncionarioAction(
  mutation: FuncionarioMutation,
  formData: FormData,
): Promise<FuncionarioActionState> {
  const { createFuncionarioRuntime } = await import("./runtime");
  const service = createFuncionarioRuntime().funcionarios;
  const result = await executeFuncionarioMutation(
    mutation,
    Object.fromEntries(formData),
    {
      authorize: requirePermission,
      requestIdFactory: randomUUID,
      execute: async (operation, input, context) => {
        if (operation === "CRIAR") await service.create(input, context);
        if (operation === "EDITAR_PESSOA")
          await service.updatePessoa(input, context);
        if (operation === "EDITAR_VINCULO")
          await service.updateVinculo(input, context);
        if (operation === "DESLIGAR") await service.desligar(input, context);
        if (operation === "READMITIR") await service.readmitir(input, context);
        if (operation === "ALTERAR_LOTACAO")
          await service.alterarLotacao(input, context);
      },
    },
  );
  if (result.status === "SUCESSO") revalidatePath("/rh-dp/funcionarios");
  return result;
}

export async function createFuncionarioAction(
  _: FuncionarioActionState,
  formData: FormData,
) {
  return runFuncionarioAction("CRIAR", formData);
}
export async function updatePessoaAction(
  _: FuncionarioActionState,
  formData: FormData,
) {
  return runFuncionarioAction("EDITAR_PESSOA", formData);
}
export async function updateVinculoAction(
  _: FuncionarioActionState,
  formData: FormData,
) {
  return runFuncionarioAction("EDITAR_VINCULO", formData);
}
export async function desligarFuncionarioAction(
  _: FuncionarioActionState,
  formData: FormData,
) {
  return runFuncionarioAction("DESLIGAR", formData);
}
export async function readmitirFuncionarioAction(
  _: FuncionarioActionState,
  formData: FormData,
) {
  return runFuncionarioAction("READMITIR", formData);
}
export async function alterarLotacaoAction(
  _: FuncionarioActionState,
  formData: FormData,
) {
  return runFuncionarioAction("ALTERAR_LOTACAO", formData);
}
