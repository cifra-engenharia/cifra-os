import { randomUUID } from "node:crypto";

export function createFuncionarioPessoaData() {
  return {
    nome: "Funcionário de Integração",
    cpf: "12345678901",
    logradouro: "Rua dos Testes",
    endereco: "100, sala 2",
    bairro: "Centro",
    cidade: "Recife",
    telefone: "8133334444",
    celular: "81999998888",
    cep: "50000000",
    sexo: "MASCULINO" as const,
    possuiDeficiencia: false,
    dataNascimento: new Date("1990-01-15T00:00:00.000Z"),
  };
}

export function createVinculoFuncionarioData(): {
  codigo: string;
  dataAdmissao: Date;
  dataDesligamento: Date | null;
  prazoExperienciaDias: number | null;
  fimPrazoExperiencia: Date | null;
  prorrogacaoDias: number | null;
  fimProrrogacao: Date | null;
} {
  return {
    codigo: `VINC-${randomUUID()}`,
    dataAdmissao: new Date("2020-01-10T00:00:00.000Z"),
    dataDesligamento: null,
    prazoExperienciaDias: 45,
    fimPrazoExperiencia: new Date("2020-02-24T00:00:00.000Z"),
    prorrogacaoDias: 45,
    fimProrrogacao: new Date("2020-04-09T00:00:00.000Z"),
  };
}
