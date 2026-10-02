import { createAdminCorrelation } from "@/modules/admin/correlation";
import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";
import { PendenciaError } from "./pendencias.service";
import { privateApiJson } from "@/core/http/private-api-response";

export function pendenciaHttpError(
  error: unknown,
  correlation: ReturnType<typeof createAdminCorrelation>,
) {
  if (error instanceof AuthorizationError)
    return correlation.privateError(error);
  if (error instanceof SyntaxError)
    return correlation.error("Revise os dados informados.", 400);
  if (error instanceof PendenciaError) {
    const messages = {
      PENDENCIA_ENTRADA_INVALIDA: ["Revise os dados informados.", 400],
      PENDENCIA_NAO_ENCONTRADA: ["Pendência não encontrada.", 404],
      PENDENCIA_EVENTO_CONFLITANTE: [
        "Evento já registrado para outro atendimento.",
        409,
      ],
      PENDENCIA_ENCERRADA: [
        "Atendimento encerrado. Reabra para continuar.",
        409,
      ],
      PENDENCIA_CONFLITO_VERSAO: [
        "A pendência foi alterada por outra operação. Atualize os detalhes antes de tentar novamente.",
        409,
      ],
      PENDENCIA_RESPONSAVEL_INVALIDO: [
        "Responsável indisponível. Escolha um usuário ativo autorizado a resolver pendências.",
        400,
      ],
      PENDENCIA_NAO_ENCERRADA: [
        "Somente atendimentos encerrados podem ser reabertos.",
        409,
      ],
      PENDENCIA_SUCESSOR_EXISTENTE: [
        "Já existe um atendimento sucessor. Consulte-o para continuar.",
        409,
      ],
    } as const;
    const [mensagem, status] = messages[error.code];
    if (error.successorId) {
      correlation.log("failed", status);
      return privateApiJson(
        {
          mensagem,
          successorId: error.successorId,
          correlationId: correlation.correlationId,
        },
        { status, headers: { "X-Correlation-ID": correlation.correlationId } },
      );
    }
    return correlation.error(mensagem, status);
  }
  return correlation.error(
    "Não foi possível concluir a operação da pendência.",
    500,
  );
}
