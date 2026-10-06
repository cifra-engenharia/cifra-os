import { z } from "zod";
import type { createAdminCorrelation } from "../correlation";
import { UsuarioPerfisError } from "./usuario-perfis.service";

export function usuarioPerfisErrorResponse(
  error: unknown,
  correlation: ReturnType<typeof createAdminCorrelation>,
) {
  if (error instanceof z.ZodError || error instanceof SyntaxError)
    return correlation.error(
      "Revise os perfis selecionados e confirme o impacto antes de salvar.",
      400,
    );
  if (error instanceof UsuarioPerfisError) {
    const messages = {
      NAO_ENCONTRADO: "Usuário não encontrado.",
      PERFIL_INVALIDO:
        "Um dos perfis não está disponível. Recarregue os perfis.",
      USUARIO_INATIVO: "Não é permitido atribuir perfis a um usuário inativo.",
      CONFLITO:
        "O usuário foi alterado. Recarregue os perfis e confira novamente.",
      IMPACTO_ALTERADO:
        "O impacto mudou. Recarregue os perfis e confira novamente.",
    };
    return correlation.error(
      messages[error.code],
      error.code === "NAO_ENCONTRADO"
        ? 404
        : error.code === "PERFIL_INVALIDO"
          ? 400
          : 409,
    );
  }
  return correlation.privateError(error);
}
