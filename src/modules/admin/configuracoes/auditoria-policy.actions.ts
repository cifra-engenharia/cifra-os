"use server";

import { createAdminCorrelation } from "@/modules/admin/correlation";
import { ConfiguracaoError } from "./configuracoes.errors";
import type { AuditoriaPolicy } from "./auditoria-policy";

export type AuditoriaPolicyActionState =
  | { status: "SUCESSO"; mensagem: string; policy: AuditoriaPolicy }
  | { status: "ERRO"; mensagem: string; correlationId: string };

export async function updateAuditoriaPolicyAction(
  input: unknown,
): Promise<AuditoriaPolicyActionState> {
  const correlation = createAdminCorrelation("configuracoes.update");
  try {
    const { createConfiguracaoRuntime } = await import("./runtime");
    const policy = await createConfiguracaoRuntime().auditoria.update(
      input,
      correlation.correlationId,
    );
    correlation.log("completed");
    return {
      status: "SUCESSO",
      policy,
      mensagem:
        "Política salva. A retenção será calculada na leitura dos registros administrativos.",
    };
  } catch (error) {
    correlation.failure(error);
    return {
      status: "ERRO",
      correlationId: correlation.correlationId,
      mensagem:
        error instanceof ConfiguracaoError
          ? error.message
          : "Não foi possível salvar a política.",
    };
  }
}
