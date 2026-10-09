import { z } from "zod";
import type { createAdminCorrelation } from "../correlation";
import { UsuarioEmailError } from "./usuario-email.contracts";
export function usuarioEmailErrorResponse(
  error: unknown,
  correlation: ReturnType<typeof createAdminCorrelation>,
) {
  if (error instanceof z.ZodError || error instanceof SyntaxError)
    return correlation.error(
      "Revise os endereços e confirme a alteração de e-mail.",
      400,
    );
  if (error instanceof UsuarioEmailError) {
    const messages = {
      NAO_ENCONTRADO: "Usuário não encontrado.",
      CONTA_ADMIN:
        "Esta operação está disponível somente para contas regulares.",
      CONFLITO: "Os dados da operação mudaram. Recarregue e confira novamente.",
      BLOQUEADO:
        "A conta tem uma alteração de e-mail pendente. Aguarde sua conclusão ou reconciliação.",
      EMAIL_DUPLICADO: "O novo e-mail já está em uso.",
      AUTH_FALHOU:
        "Não foi possível alterar o e-mail no serviço de autenticação.",
      COMPENSADA:
        "A alteração não foi concluída. O e-mail anterior foi preservado.",
      INCONSISTENTE:
        "A conta permanece bloqueada até conferir a consistência do e-mail. Solicite reconciliação ao administrador.",
      EM_ANDAMENTO:
        "Já existe uma alteração em andamento. Aguarde e repita a mesma operação.",
    };
    return correlation.error(
      messages[error.code],
      error.code === "NAO_ENCONTRADO"
        ? 404
        : error.code === "AUTH_FALHOU"
          ? 502
          : 409,
    );
  }
  return correlation.privateError(error);
}
