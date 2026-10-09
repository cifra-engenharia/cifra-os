export type ClienteErrorCode =
  | "CLIENTE_NAO_ENCONTRADO"
  | "CLIENTE_NOME_DUPLICADO"
  | "CLIENTE_CNPJ_DUPLICADO"
  | "CLIENTE_INATIVO_EXISTENTE"
  | "CLIENTE_INATIVO"
  | "CLIENTE_CONFLITO_VERSAO";

const messages: Record<ClienteErrorCode, string> = {
  CLIENTE_NAO_ENCONTRADO: "Cliente não encontrado.",
  CLIENTE_NOME_DUPLICADO: "Já existe um cliente com esse nome.",
  CLIENTE_CNPJ_DUPLICADO:
    "Já existe um cliente com esse CNPJ, inclusive entre os inativos.",
  CLIENTE_INATIVO_EXISTENTE:
    "Já existe um cliente inativo com esse nome. Reative o cadastro existente.",
  CLIENTE_INATIVO: "Reative o cliente antes de alterá-lo.",
  CLIENTE_CONFLITO_VERSAO:
    "O cliente foi alterado por outra pessoa. Atualize a página e tente novamente.",
};

export class ClienteError extends Error {
  constructor(readonly code: ClienteErrorCode) {
    super(messages[code]);
    this.name = "ClienteError";
  }
}
