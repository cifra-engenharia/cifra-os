import { z } from "zod";
import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";
import { createAdminCorrelation } from "../correlation";
import { ReenvioError } from "./reenvios.contracts";
export function reenvioHttpError(
  error: unknown,
  correlation: ReturnType<typeof createAdminCorrelation>,
) {
  if (error instanceof AuthorizationError)
    return correlation.privateError(error);
  if (error instanceof SyntaxError || error instanceof z.ZodError)
    return correlation.error("Revise os dados informados.", 400);
  if (error instanceof ReenvioError) {
    const messages = {
      NAO_ENCONTRADA: ["Entrega não encontrada.", 404],
      CONFLITO: [
        "A entrega ou a solicitação mudou. Atualize os detalhes antes de autorizar um novo envio.",
        409,
      ],
      CONFERENCIA: [
        "Registre a conferência e confirme o risco de envio duplicado.",
        400,
      ],
    } as const;
    const [message, status] = messages[error.code];
    return correlation.error(message, status);
  }
  return correlation.error(
    "Não foi possível concluir a operação de entrega.",
    500,
  );
}
