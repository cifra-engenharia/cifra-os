import { z } from "zod";
import type { createAdminCorrelation } from "../correlation";
import { UsuarioStatusError } from "./usuario-status.service";

export function usuarioStatusErrorResponse(
  error: unknown,
  correlation: ReturnType<typeof createAdminCorrelation>,
) {
  if (error instanceof z.ZodError || error instanceof SyntaxError)
    return correlation.error(
      "Revise os dados e confirme a alteração de status.",
      400,
    );
  if (error instanceof UsuarioStatusError) {
    const messages = {
      NAO_ENCONTRADO: "Usuário não encontrado.",
      CONTA_ADMIN:
        "Esta operação está disponível somente para contas regulares.",
      CONFLITO: "O usuário foi alterado. Recarregue e confira novamente.",
      TRANSICAO_INVALIDA: "Esta transição de status não é permitida.",
      IMPACTO_ALTERADO: "O impacto mudou. Recarregue e confira novamente.",
    };
    return correlation.error(
      messages[error.code],
      error.code === "NAO_ENCONTRADO" ? 404 : 409,
    );
  }
  return correlation.privateError(error);
}
