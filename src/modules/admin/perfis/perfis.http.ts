import { z } from "zod";
import { privateApiJson } from "@/core/http/private-api-response";
import { createAdminCorrelation } from "../correlation";
import { PerfilError } from "./perfis.service";

export function perfilErrorResponse(
  error: unknown,
  correlation: ReturnType<typeof createAdminCorrelation>,
) {
  if (error instanceof z.ZodError || error instanceof SyntaxError)
    return correlation.error(
      "Revise os dados e confirme o impacto antes de continuar.",
      400,
    );
  if (error instanceof PerfilError) {
    const messages = {
      NAO_ENCONTRADO: "Perfil não encontrado.",
      PERMISSAO_INVALIDA:
        "Selecione somente permissões do catálogo oficial disponível.",
      DUPLICADO:
        "Já existe um perfil com esse nome. Se estiver inativo, reative o cadastro existente.",
      CONFLITO:
        "O perfil foi alterado. Atualize a listagem e confira os dados novamente.",
      IMPACTO_ALTERADO:
        "Os usuários afetados mudaram. Consulte o impacto novamente antes de confirmar.",
    };
    if (error.code === "DUPLICADO") {
      correlation.log("failed", 409);
      // Only minimal profile data, never permissions or associated users.
      return privateApiJson(
        {
          mensagem: messages.DUPLICADO,
          existente: error.existente,
          correlationId: correlation.correlationId,
        },
        {
          status: 409,
          headers: { "X-Correlation-ID": correlation.correlationId },
        },
      );
    }
    return correlation.error(
      messages[error.code],
      error.code === "NAO_ENCONTRADO"
        ? 404
        : error.code === "PERMISSAO_INVALIDA"
          ? 400
          : 409,
    );
  }
  return correlation.privateError(error);
}
