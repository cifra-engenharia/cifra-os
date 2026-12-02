"use server";

import { registerFormAccessContext } from "@/modules/auth/incorporacao/request-context.server";

import { randomUUID } from "node:crypto";

import { requirePermission } from "@/modules/auth/authorization/authorization.server";
import { createAdminCorrelation } from "@/modules/admin/correlation";

import { CONFIGURACOES_CATALOGO } from "./configuracoes.catalog";
import { ConfiguracaoError } from "./configuracoes.errors";

export type ConfiguracaoActionState =
  | { status: "INICIAL" }
  | { status: "SUCESSO"; mensagem: string }
  | { status: "ERRO"; mensagem: string; correlationId: string };

export async function executeConfiguracaoUpdate(
  input: Record<string, string>,
  dependencies: {
    findPermission(chave: string): string;
    authorize(permission: string): Promise<{ usuarioId: string }>;
    update(
      input: {
        chave: string;
        valor: unknown;
        versao: number | null;
        confirmada: boolean;
      },
      context: { usuarioId: string; requestId: string },
    ): Promise<void>;
    requestIdFactory(): string;
  },
): Promise<ConfiguracaoActionState> {
  const correlation = createAdminCorrelation(
    "configuracoes.update",
    dependencies.requestIdFactory,
  );
  try {
    await dependencies.authorize("admin.configuracoes.visualizar");
    const permission = dependencies.findPermission(input.chave ?? "");
    const user = await dependencies.authorize(permission);
    const parsedValue = JSON.parse(input.valor ?? "");
    const rawVersion = input.versao?.trim() ?? "";
    const version =
      rawVersion === ""
        ? null
        : /^\d+$/.test(rawVersion)
          ? Number(rawVersion)
          : Number.NaN;
    await dependencies.update(
      {
        chave: input.chave,
        valor: parsedValue,
        versao: version,
        confirmada: input.confirmacao === "on",
      },
      { usuarioId: user.usuarioId, requestId: correlation.correlationId },
    );
    correlation.log("completed");
    return {
      status: "SUCESSO",
      mensagem: "Configuração atualizada com sucesso.",
    };
  } catch (error) {
    correlation.failure(error);
    return {
      status: "ERRO",
      correlationId: correlation.correlationId,
      mensagem:
        error instanceof ConfiguracaoError
          ? error.message
          : "Não foi possível concluir a operação.",
    };
  }
}

export async function updateConfiguracaoAction(
  _previous: ConfiguracaoActionState,
  formData: FormData,
): Promise<ConfiguracaoActionState> {
  await registerFormAccessContext(formData);
  const { createConfiguracaoRuntime } = await import("./runtime");
  const runtime = createConfiguracaoRuntime();
  return executeConfiguracaoUpdate(
    Object.fromEntries(formData) as Record<string, string>,
    {
      findPermission: (chave) => {
        const definition = CONFIGURACOES_CATALOGO.find(chave);
        if (!definition) {
          throw new ConfiguracaoError("CONFIGURACAO_NAO_DEFINIDA");
        }
        return definition.permissao;
      },
      authorize: requirePermission,
      update: async (input, context) => {
        await runtime.configuracoes.update(input, context);
      },
      requestIdFactory: randomUUID,
    },
  );
}
