export type ContratoErrorCode =
  | "CONTRATO_CODIGO_DUPLICADO"
  | "CONTRATO_CLIENTE_INVALIDO"
  | "CONTRATO_ESTADO_INVALIDO"
  | "CONTRATO_GESTOR_INVALIDO"
  | "CONTRATO_DIRETOR_INVALIDO";

const messages: Record<ContratoErrorCode, string> = {
  CONTRATO_CODIGO_DUPLICADO: "Já existe um Contrato ativo com esse código.",
  CONTRATO_CLIENTE_INVALIDO: "Selecione um cliente ativo.",
  CONTRATO_ESTADO_INVALIDO: "Selecione um Estado válido.",
  CONTRATO_GESTOR_INVALIDO: "Selecione um gestor com vínculo ativo.",
  CONTRATO_DIRETOR_INVALIDO: "Selecione um diretor com vínculo ativo.",
};

export class ContratoError extends Error {
  constructor(readonly code: ContratoErrorCode) {
    super(messages[code]);
    this.name = "ContratoError";
  }
}
