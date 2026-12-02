"use server";

import { registerFormAccessContext } from "@/modules/auth/incorporacao/request-context.server";

import { randomUUID } from "node:crypto";
import { z } from "zod";
import { requireAllPermissions } from "@/modules/auth/authorization/authorization.server";
import { requirePermission } from "@/modules/auth/authorization/authorization.server";
import type { ContratoActionState } from "./contratos.action-state";
import { ContratoError } from "./contratos.errors";
import { CONTRATO_PERMISSIONS } from "./contratos.permissions";

export async function executeContratoCreate(
  input: unknown,
  dependencies: {
    authorize(permissions: readonly string[]): Promise<{ usuarioId: string }>;
    execute(
      input: unknown,
      context: { usuarioId: string; requestId: string },
    ): Promise<{ id: string }>;
    requestIdFactory(): string;
  },
): Promise<ContratoActionState> {
  try {
    const user = await dependencies.authorize([
      CONTRATO_PERMISSIONS.criar,
      CONTRATO_PERMISSIONS.editarValor,
    ]);
    const contrato = await dependencies.execute(input, {
      usuarioId: user.usuarioId,
      requestId: dependencies.requestIdFactory(),
    });
    return {
      status: "SUCESSO",
      mensagem: "Contrato criado com sucesso.",
      contratoId: contrato.id,
    };
  } catch (error) {
    if (error instanceof ContratoError || error instanceof z.ZodError) {
      return {
        status: "ERRO",
        ...(error instanceof z.ZodError
          ? validationError(error)
          : { mensagem: error.message }),
      };
    }
    return { status: "ERRO", mensagem: "Não foi possível criar o contrato." };
  }
}

export async function createContratoAction(
  _previous: ContratoActionState,
  formData: FormData,
): Promise<ContratoActionState> {
  await registerFormAccessContext(formData);
  const { createContratoRuntime } = await import("./runtime");
  return executeContratoCreate(contratoFormDataInput(formData), {
    authorize: requireAllPermissions,
    execute: (input, context) =>
      createContratoRuntime().contratos.create(input, context),
    requestIdFactory: randomUUID,
  });
}

const FINANCIAL_FIELDS = [
  "valorContratual",
  "saldoEstimado",
  "percExecutado",
] as const;

function contratoFormDataInput(formData: FormData): Record<string, unknown> {
  const input: Record<string, unknown> = Object.fromEntries(formData);
  if (formData.has("garantias")) {
    try {
      input.garantias = JSON.parse(String(formData.get("garantias")));
    } catch {
      input.garantias = "INVALIDO";
    }
  }
  return input;
}

function validationError(error: z.ZodError) {
  const issue = error.issues[0];
  const garantia =
    issue?.path[0] === "garantias" && typeof issue.path[1] === "number";
  return {
    mensagem: garantia
      ? `Garantia ${Number(issue.path[1]) + 1}: ${issue.message}`
      : (issue?.message ?? "Revise os dados informados."),
    ...(garantia ? { garantiaIndex: Number(issue.path[1]) } : {}),
  };
}

export async function executeContratoUpdate(
  input: Record<string, unknown>,
  dependencies: {
    authorize(permissions: readonly string[]): Promise<{ usuarioId: string }>;
    execute(
      input: unknown,
      context: {
        usuarioId: string;
        requestId: string;
        authorizeFinancial: () => Promise<void>;
      },
    ): Promise<{ id: string }>;
    requestIdFactory(): string;
  },
): Promise<ContratoActionState> {
  try {
    const permissions: string[] = [CONTRATO_PERMISSIONS.editar];
    if (FINANCIAL_FIELDS.some((field) => Object.hasOwn(input, field)))
      permissions.push(CONTRATO_PERMISSIONS.editarValor);
    const user = await dependencies.authorize(permissions);
    const contrato = await dependencies.execute(input, {
      usuarioId: user.usuarioId,
      requestId: dependencies.requestIdFactory(),
      authorizeFinancial: async () => {
        const authorized = await dependencies.authorize([
          CONTRATO_PERMISSIONS.editar,
          CONTRATO_PERMISSIONS.editarValor,
        ]);
        if (authorized.usuarioId !== user.usuarioId)
          throw new Error("Autorização inválida.");
      },
    });
    return {
      status: "SUCESSO",
      mensagem: "Contrato atualizado com sucesso.",
      contratoId: contrato.id,
    };
  } catch (error) {
    if (error instanceof ContratoError || error instanceof z.ZodError)
      return {
        status: "ERRO",
        ...(error instanceof z.ZodError
          ? validationError(error)
          : { mensagem: error.message }),
      };
    return {
      status: "ERRO",
      mensagem: "Não foi possível atualizar o contrato.",
    };
  }
}

export async function updateContratoAction(
  _previous: ContratoActionState,
  formData: FormData,
): Promise<ContratoActionState> {
  await registerFormAccessContext(formData);
  const { createContratoRuntime } = await import("./runtime");
  return executeContratoUpdate(contratoFormDataInput(formData), {
    authorize: requireAllPermissions,
    execute: (input, context) =>
      createContratoRuntime().contratos.update(input, context),
    requestIdFactory: randomUUID,
  });
}

async function runStatusAction(
  operation: "INATIVAR" | "REATIVAR",
  formData: FormData,
): Promise<ContratoActionState> {
  await registerFormAccessContext(formData);
  try {
    const permission =
      operation === "INATIVAR"
        ? CONTRATO_PERMISSIONS.inativar
        : CONTRATO_PERMISSIONS.reativar;
    const user = await requirePermission(permission);
    const runtime = (await import("./runtime")).createContratoRuntime();
    const input = Object.fromEntries(formData);
    const contrato =
      operation === "INATIVAR"
        ? await runtime.contratos.inactivate(input, {
            usuarioId: user.usuarioId,
            requestId: randomUUID(),
          })
        : await runtime.contratos.reactivate(input, {
            usuarioId: user.usuarioId,
            requestId: randomUUID(),
          });
    return {
      status: "SUCESSO",
      mensagem:
        operation === "INATIVAR"
          ? "Contrato inativado com sucesso."
          : "Contrato reativado com sucesso.",
      contratoId: contrato.id,
    };
  } catch (error) {
    if (error instanceof ContratoError || error instanceof z.ZodError)
      return {
        status: "ERRO",
        mensagem:
          error instanceof z.ZodError
            ? (error.issues[0]?.message ?? "Revise os dados informados.")
            : error.message,
      };
    return {
      status: "ERRO",
      mensagem: "Não foi possível concluir a operação.",
    };
  }
}

export async function inactivateContratoAction(
  _previous: ContratoActionState,
  formData: FormData,
) {
  return runStatusAction("INATIVAR", formData);
}
export async function reactivateContratoAction(
  _previous: ContratoActionState,
  formData: FormData,
) {
  return runStatusAction("REATIVAR", formData);
}
