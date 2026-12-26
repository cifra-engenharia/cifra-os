export type FuncionarioErrorCode =
  | "FUNCIONARIO_NAO_ENCONTRADO"
  | "VINCULO_NAO_ENCONTRADO"
  | "SETOR_INVALIDO"
  | "CPF_INVALIDO"
  | "CPF_JA_CADASTRADO"
  | "CODIGO_DUPLICADO"
  | "VINCULO_ATIVO_EXISTENTE"
  | "VINCULO_JA_DESLIGADO"
  | "FUNCIONARIO_SEM_VINCULO_ATIVO"
  | "CARGO_INATIVO_OU_INEXISTENTE"
  | "CONTRATO_INATIVO_OU_INEXISTENTE"
  | "CONFLITO_VERSAO"
  | "IMPORTACAO_EM_ANDAMENTO"
  | "MOVIMENTACAO_ATUAL_INEXISTENTE"
  | "DATAS_INCOERENTES";

const messages: Record<FuncionarioErrorCode, string> = {
  FUNCIONARIO_NAO_ENCONTRADO: "Funcionário não encontrado.",
  VINCULO_NAO_ENCONTRADO: "Vínculo empregatício não encontrado.",
  SETOR_INVALIDO:"Selecione um setor ativo.",
  CPF_INVALIDO: "Informe um CPF válido com 11 dígitos.",
  CPF_JA_CADASTRADO: "Já existe outra pessoa cadastrada com este CPF.",
  CODIGO_DUPLICADO: "Este código de vínculo já foi utilizado.",
  VINCULO_ATIVO_EXISTENTE: "O funcionário já possui um vínculo ativo.",
  VINCULO_JA_DESLIGADO: "O vínculo informado já está encerrado.",
  FUNCIONARIO_SEM_VINCULO_ATIVO:
    "O funcionário não possui vínculo ativo para esta operação.",
  CARGO_INATIVO_OU_INEXISTENTE: "Selecione um cargo ativo.",
  CONTRATO_INATIVO_OU_INEXISTENTE: "Selecione um centro de custo ativo.",
  CONFLITO_VERSAO:
    "Os dados foram alterados por outra pessoa. Atualize a página e tente novamente.",
  IMPORTACAO_EM_ANDAMENTO:
    "Uma importação de funcionários está em andamento. Aguarde e tente novamente.",
  MOVIMENTACAO_ATUAL_INEXISTENTE:
    "A lotação atual do vínculo não foi encontrada.",
  DATAS_INCOERENTES:
    "A data de desligamento não pode ser anterior à data de admissão.",
};

export class FuncionarioError extends Error {
  constructor(readonly code: FuncionarioErrorCode) {
    super(messages[code]);
    this.name = "FuncionarioError";
  }
}
