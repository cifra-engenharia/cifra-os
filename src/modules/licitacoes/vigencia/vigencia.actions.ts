"use server";

import { randomUUID } from "node:crypto";

import { z } from "zod";

import { requirePermission } from "@/modules/auth/authorization/authorization.server";

import type { VigenciaActionState } from "./vigencia.action-state";
import { VigenciaError } from "./vigencia.errors";
import { VIGENCIA_PERMISSIONS } from "./vigencia.permissions";

type VigenciaMutation = "CRIAR" | "EDITAR" | "INATIVAR" | "REORDENAR";

const successMessages = {
  CRIAR: "Faixa de vigência criada com sucesso.",
  EDITAR: "Faixa de vigência atualizada com sucesso.",
  INATIVAR: "Faixa de vigência inativada com sucesso.",
  REORDENAR: "Ordem das faixas atualizada com sucesso.",
} as const;

export async function executeVigenciaMutation(
  mutation: VigenciaMutation,
  input: unknown,
  dependencies: {
    authorize(permission: string): Promise<{ usuarioId: string }>;
    execute(
      mutation: VigenciaMutation,
      input: unknown,
      context: { usuarioId: string; requestId: string },
    ): Promise<void>;
    requestIdFactory(): string;
  },
): Promise<VigenciaActionState> {
  try {
    const user = await dependencies.authorize(VIGENCIA_PERMISSIONS.editar);
    await dependencies.execute(mutation, input, {
      usuarioId: user.usuarioId,
      requestId: dependencies.requestIdFactory(),
    });
    return { status: "SUCESSO", mensagem: successMessages[mutation] };
  } catch (error) {
    if (error instanceof VigenciaError || error instanceof z.ZodError) {
      return {
        status: "ERRO",
        mensagem:
          error instanceof VigenciaError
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

async function runVigenciaAction(
  mutation: VigenciaMutation,
  formData: FormData,
): Promise<VigenciaActionState> {
  const { createVigenciaRuntime } = await import("./runtime");
  const vigencia = createVigenciaRuntime().vigencia;
  return executeVigenciaMutation(mutation, Object.fromEntries(formData), {
    authorize: requirePermission,
    execute: async (operation, input, context) => {
      if (operation === "CRIAR") await vigencia.create(input, context);
      if (operation === "EDITAR") await vigencia.update(input, context);
      if (operation === "INATIVAR") await vigencia.inactivate(input, context);
      if (operation === "REORDENAR") await vigencia.reorder(input, context);
    },
    requestIdFactory: randomUUID,
  });
}

export async function createFaixaVigenciaAction(
  _previous: VigenciaActionState,
  formData: FormData,
) {
  return runVigenciaAction("CRIAR", formData);
}

export async function updateFaixaVigenciaAction(
  _previous: VigenciaActionState,
  formData: FormData,
) {
  return runVigenciaAction("EDITAR", formData);
}

export async function inactivateFaixaVigenciaAction(
  _previous: VigenciaActionState,
  formData: FormData,
) {
  return runVigenciaAction("INATIVAR", formData);
}

export async function reorderFaixasVigenciaAction(
  _previous: VigenciaActionState,
  formData: FormData,
) {
  return runVigenciaAction("REORDENAR", formData);
}
