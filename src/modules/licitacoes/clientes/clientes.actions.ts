"use server";

import { registerFormAccessContext } from "@/modules/auth/incorporacao/request-context.server";

import { randomUUID } from "node:crypto";

import { z } from "zod";

import { requirePermission } from "@/modules/auth/authorization/authorization.server";

import type { ClienteActionState } from "./clientes.action-state";
import { ClienteError } from "./clientes.errors";
import { CLIENTE_PERMISSIONS } from "./clientes.permissions";

type ClienteMutation = "CRIAR" | "EDITAR" | "INATIVAR" | "REATIVAR";

const permissionsByMutation = {
  CRIAR: CLIENTE_PERMISSIONS.criar,
  EDITAR: CLIENTE_PERMISSIONS.editar,
  INATIVAR: CLIENTE_PERMISSIONS.inativar,
  REATIVAR: CLIENTE_PERMISSIONS.reativar,
} as const;

const successMessages = {
  CRIAR: "Cliente criado com sucesso.",
  EDITAR: "Cliente atualizado com sucesso.",
  INATIVAR: "Cliente inativado com sucesso.",
  REATIVAR: "Cliente reativado com sucesso.",
} as const;

export async function executeClienteMutation(
  mutation: ClienteMutation,
  input: unknown,
  dependencies: {
    authorize(permission: string): Promise<{ usuarioId: string }>;
    execute(
      mutation: ClienteMutation,
      input: unknown,
      context: { usuarioId: string; requestId: string },
    ): Promise<void>;
    requestIdFactory(): string;
  },
): Promise<ClienteActionState> {
  try {
    const user = await dependencies.authorize(permissionsByMutation[mutation]);
    await dependencies.execute(mutation, input, {
      usuarioId: user.usuarioId,
      requestId: dependencies.requestIdFactory(),
    });
    return { status: "SUCESSO", mensagem: successMessages[mutation] };
  } catch (error) {
    if (error instanceof ClienteError || error instanceof z.ZodError) {
      return {
        status: "ERRO",
        mensagem:
          error instanceof ClienteError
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

async function runClienteAction(
  mutation: ClienteMutation,
  formData: FormData,
): Promise<ClienteActionState> {
  await registerFormAccessContext(formData);
  const { createClienteRuntime } = await import("./runtime");
  const runtime = createClienteRuntime();
  return executeClienteMutation(mutation, Object.fromEntries(formData), {
    authorize: requirePermission,
    execute: async (operation, input, context) => {
      if (operation === "CRIAR") await runtime.clientes.create(input, context);
      if (operation === "EDITAR") await runtime.clientes.update(input, context);
      if (operation === "INATIVAR")
        await runtime.clientes.inactivate(input, context);
      if (operation === "REATIVAR")
        await runtime.clientes.reactivate(input, context);
    },
    requestIdFactory: randomUUID,
  });
}

export async function createClienteAction(
  _previous: ClienteActionState,
  formData: FormData,
): Promise<ClienteActionState> {
  return runClienteAction("CRIAR", formData);
}

export async function updateClienteAction(
  _previous: ClienteActionState,
  formData: FormData,
): Promise<ClienteActionState> {
  return runClienteAction("EDITAR", formData);
}

export async function inactivateClienteAction(
  _previous: ClienteActionState,
  formData: FormData,
): Promise<ClienteActionState> {
  return runClienteAction("INATIVAR", formData);
}

export async function reactivateClienteAction(
  _previous: ClienteActionState,
  formData: FormData,
): Promise<ClienteActionState> {
  return runClienteAction("REATIVAR", formData);
}
