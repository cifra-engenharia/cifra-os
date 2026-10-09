import { createAdminCorrelation } from "@/modules/admin/correlation";
import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";
import { NotificacaoError } from "./notificacoes.service";
export function notificacaoHttpError(
  error: unknown,
  correlation: ReturnType<typeof createAdminCorrelation>,
) {
  if (error instanceof AuthorizationError)
    return correlation.privateError(error);
  if (error instanceof SyntaxError)
    return correlation.error("Revise os dados informados.", 400);
  if (error instanceof NotificacaoError) {
    const messages = {
      NOTIFICACAO_ENTRADA_INVALIDA: ["Revise os dados informados.", 400],
      NOTIFICACAO_NAO_ENCONTRADA: ["Notificação não encontrada.", 404],
      NOTIFICACAO_NAO_LIDA: [
        "Marque a notificação como lida antes de arquivar.",
        409,
      ],
    } as const;
    const [message, status] = messages[error.code];
    return correlation.error(message, status);
  }
  return correlation.error(
    "Não foi possível concluir a operação da notificação.",
    500,
  );
}
