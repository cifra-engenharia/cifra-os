"use server";

import { randomUUID } from "node:crypto";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requirePermission } from "@/modules/auth/authorization/authorization.server";

import { CargoError } from "./cargos.errors";
import { CARGO_PERMISSIONS } from "./cargos.permissions";

export type CargoActionState =
  | { status: "INICIAL" }
  | { status: "SUCESSO"; mensagem: string }
  | { status: "ERRO"; mensagem: string };

export const INITIAL_CARGO_ACTION_STATE: CargoActionState = {
  status: "INICIAL",
};

type CargoMutation = "CRIAR" | "EDITAR" | "INATIVAR" | "REATIVAR";

const permissionsByMutation = {
  CRIAR: CARGO_PERMISSIONS.criar,
  EDITAR: CARGO_PERMISSIONS.editar,
  INATIVAR: CARGO_PERMISSIONS.inativar,
  REATIVAR: CARGO_PERMISSIONS.reativar,
} as const;

const successMessages = {
  CRIAR: "Cargo criado com sucesso.",
  EDITAR: "Cargo atualizado com sucesso.",
  INATIVAR: "Cargo inativado com sucesso.",
  REATIVAR: "Cargo reativado com sucesso.",
} as const;

export async function executeCargoMutation(
  mutation: CargoMutation,
  input: unknown,
  dependencies: {
    authorize(permission: string): Promise<{ usuarioId: string }>;
    execute(
      mutation: CargoMutation,
      input: unknown,
      context: { usuarioId: string; requestId: string },
    ): Promise<void>;
    requestIdFactory(): string;
  },
): Promise<CargoActionState> {
  try {
    const user = await dependencies.authorize(permissionsByMutation[mutation]);
    await dependencies.execute(mutation, input, {
      usuarioId: user.usuarioId,
      requestId: dependencies.requestIdFactory(),
    });
    return { status: "SUCESSO", mensagem: successMessages[mutation] };
  } catch (error) {
    if (error instanceof CargoError || error instanceof z.ZodError) {
      return {
        status: "ERRO",
        mensagem:
          error instanceof CargoError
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

async function runCargoAction(
  mutation: CargoMutation,
  formData: FormData,
): Promise<CargoActionState> {
  const { createCargoRuntime } = await import("./runtime");
  const runtime = createCargoRuntime();
  const result = await executeCargoMutation(
    mutation,
    Object.fromEntries(formData),
    {
      authorize: requirePermission,
      execute: async (operation, input, context) => {
        if (operation === "CRIAR") await runtime.cargos.create(input, context);
        if (operation === "EDITAR") await runtime.cargos.update(input, context);
        if (operation === "INATIVAR")
          await runtime.cargos.inactivate(input, context);
        if (operation === "REATIVAR")
          await runtime.cargos.reactivate(input, context);
      },
      requestIdFactory: randomUUID,
    },
  );

  if (result.status === "SUCESSO") revalidatePath("/rh-dp/cargos");
  return result;
}

export async function createCargoAction(
  _previous: CargoActionState,
  formData: FormData,
): Promise<CargoActionState> {
  return runCargoAction("CRIAR", formData);
}

export async function updateCargoAction(
  _previous: CargoActionState,
  formData: FormData,
): Promise<CargoActionState> {
  return runCargoAction("EDITAR", formData);
}

export async function inactivateCargoAction(
  _previous: CargoActionState,
  formData: FormData,
): Promise<CargoActionState> {
  return runCargoAction("INATIVAR", formData);
}

export async function reactivateCargoAction(
  _previous: CargoActionState,
  formData: FormData,
): Promise<CargoActionState> {
  return runCargoAction("REATIVAR", formData);
}
