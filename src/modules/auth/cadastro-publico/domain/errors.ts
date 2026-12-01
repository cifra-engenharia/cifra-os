export type CadastroPublicoErrorCode =
  | "ENTRADA_INVALIDA"
  | "REQUEST_ID_CONFLITANTE"
  | "FUNCIONARIO_NAO_ELEGIVEL"
  | "PENDENCIA_EMAIL_CONFLITANTE"
  | "LIMITE_REENVIOS_ATINGIDO"
  | "PENDENCIA_NAO_ENCONTRADA"
  | "TRANSICAO_INVALIDA"
  | "VERSAO_CONFLITANTE"
  | "AUTH_USER_ID_CONFLITANTE"
  | "CADASTRO_NAO_CONCLUIDO";

export type CodigoInconsistenciaVinculoAuth =
  | "METADATA_FUNCIONARIO_INVALIDA"
  | "PENDENCIA_NAO_ENCONTRADA"
  | "AUTH_USER_DIVERGENTE"
  | "PROVA_NAVEGADOR_INVALIDA"
  | "EMAIL_DIVERGENTE"
  | "FUNCIONARIO_DIVERGENTE"
  | "FUNCIONARIO_INATIVO"
  | "STATUS_PENDENCIA_INCOMPATIVEL"
  | "USUARIO_LOCAL_CONFLITANTE"
  | "USUARIO_LOCAL_INATIVO";

const errorMessages: Record<CadastroPublicoErrorCode, string> = {
  ENTRADA_INVALIDA: "Os dados internos da operação são inválidos.",
  REQUEST_ID_CONFLITANTE: "O identificador da requisição está em conflito.",
  FUNCIONARIO_NAO_ELEGIVEL: "O funcionário não está elegível para o cadastro.",
  PENDENCIA_EMAIL_CONFLITANTE: "A pendência de cadastro está em conflito.",
  LIMITE_REENVIOS_ATINGIDO: "O limite de reenvios foi atingido.",
  PENDENCIA_NAO_ENCONTRADA: "A pendência de cadastro não foi encontrada.",
  TRANSICAO_INVALIDA: "A transição da pendência não é permitida.",
  VERSAO_CONFLITANTE: "A pendência foi alterada por outra operação.",
  AUTH_USER_ID_CONFLITANTE: "O identificador de autenticação está em conflito.",
  CADASTRO_NAO_CONCLUIDO: "Não foi possível concluir o cadastro.",
};

export class CadastroPublicoError extends Error {
  constructor(public readonly code: CadastroPublicoErrorCode) {
    super(errorMessages[code]);
    this.name = "CadastroPublicoError";
  }
}

export class InconsistenciaVinculoAuthError extends Error {
  constructor(public readonly code: CodigoInconsistenciaVinculoAuth) {
    super("O vínculo de autenticação está inconsistente.");
    this.name = "InconsistenciaVinculoAuthError";
  }
}
