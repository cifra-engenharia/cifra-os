export type CargoErrorCode =
  | "CARGO_NAO_ENCONTRADO"
  | "CARGO_NOME_DUPLICADO"
  | "CARGO_INATIVO"
  | "CARGO_CONFLITO_VERSAO";

const messages: Record<CargoErrorCode, string> = {
  CARGO_NAO_ENCONTRADO: "Cargo não encontrado.",
  CARGO_NOME_DUPLICADO: "Já existe um cargo com esse nome.",
  CARGO_INATIVO: "O cargo selecionado está inativo.",
  CARGO_CONFLITO_VERSAO:
    "O cargo foi alterado por outra pessoa. Atualize a página e tente novamente.",
};

export class CargoError extends Error {
  constructor(readonly code: CargoErrorCode) {
    super(messages[code]);
    this.name = "CargoError";
  }
}
