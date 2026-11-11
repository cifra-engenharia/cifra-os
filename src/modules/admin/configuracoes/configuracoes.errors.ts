export type ConfiguracaoErrorCode =
  | "CONFIGURACAO_EDICAO_CONJUNTA"
  | "CONFIGURACAO_ACESSO_NEGADO"
  | "CONFIGURACAO_NAO_DEFINIDA"
  | "CONFIGURACAO_VALOR_INVALIDO"
  | "CONFIGURACAO_CONFLITO_VERSAO"
  | "CONFIGURACAO_CONFIRMACAO_OBRIGATORIA";

const messages: Record<ConfiguracaoErrorCode, string> = {
  CONFIGURACAO_EDICAO_CONJUNTA:
    "Salve prazo e alcance juntos no formulário de Auditoria.",
  CONFIGURACAO_ACESSO_NEGADO: "Somente o Admin pode alterar esta configuração.",
  CONFIGURACAO_NAO_DEFINIDA: "A configuração informada não existe.",
  CONFIGURACAO_VALOR_INVALIDO: "O valor informado é inválido.",
  CONFIGURACAO_CONFLITO_VERSAO:
    "A configuração foi alterada por outra pessoa. Atualize os dados e tente novamente.",
  CONFIGURACAO_CONFIRMACAO_OBRIGATORIA:
    "Confirme explicitamente a alteração crítica.",
};

export class ConfiguracaoError extends Error {
  constructor(readonly code: ConfiguracaoErrorCode) {
    super(messages[code]);
    this.name = "ConfiguracaoError";
  }
}
