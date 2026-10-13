export type ContratoErrorCode =
  | "CONTRATO_CODIGO_DUPLICADO"
  | "CONTRATO_GARANTIA_INVALIDA"
  | "CONTRATO_GARANTIA_PERMISSAO"
  | "CONTRATO_CLIENTE_INVALIDO"
  | "CONTRATO_ESTADO_INVALIDO"
  | "CONTRATO_GESTOR_INVALIDO"
  | "CONTRATO_DIRETOR_INVALIDO"
  | "CONTRATO_NAO_ENCONTRADO"
  | "CONTRATO_INATIVO"
  | "CONTRATO_CONFLITO"
  | "CONTRATO_TRANSICAO_INVALIDA"
  | "CONTRATO_EXPORTACAO_LIMITE_EXCEDIDO";

const messages: Record<ContratoErrorCode, string> = {
  CONTRATO_GARANTIA_INVALIDA:
    "Uma garantia informada não pertence a este contrato.",
  CONTRATO_GARANTIA_PERMISSAO:
    "É necessária permissão para editar valores ao informar valores ou remover garantias salvas.",
  CONTRATO_CODIGO_DUPLICADO: "Já existe um Contrato ativo com esse código.",
  CONTRATO_CLIENTE_INVALIDO: "Selecione um cliente ativo.",
  CONTRATO_ESTADO_INVALIDO: "Selecione um Estado válido.",
  CONTRATO_GESTOR_INVALIDO:
    "Selecione um gestor com vínculo ativo e cargo atual de Gerência.",
  CONTRATO_DIRETOR_INVALIDO:
    "Selecione um diretor com vínculo ativo e cargo atual de Diretoria.",
  CONTRATO_NAO_ENCONTRADO: "Contrato não encontrado.",
  CONTRATO_INATIVO: "Contratos inativos não podem ser editados.",
  CONTRATO_CONFLITO:
    "O Contrato foi alterado por outra pessoa. Recarregue a página.",
  CONTRATO_TRANSICAO_INVALIDA:
    "Esta transição de status não é permitida para o Contrato atual.",
  CONTRATO_EXPORTACAO_LIMITE_EXCEDIDO:
    "A exportação possui mais de 10.000 contratos. Refine os filtros e tente novamente.",
};

export class ContratoError extends Error {
  constructor(readonly code: ContratoErrorCode) {
    super(messages[code]);
    this.name = "ContratoError";
  }
}
