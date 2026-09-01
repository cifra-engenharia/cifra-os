import { describe, expect, it } from "vitest";

import { createFuncionarioSchema } from "./funcionarios.schemas";

describe("schema de funcionários", () => {
  it("assume falso para deficiência quando o checkbox não é enviado", () => {
    const result = createFuncionarioSchema.parse({
      nome: "Maria da Silva",
      cpf: "12345678901",
      cep: "50000000",
      sexo: "FEMININO",
      dataNascimento: "1990-01-10",
      codigo: "FUN-001",
      dataAdmissao: "2026-01-10",
    });

    expect(result).toMatchObject({
      possuiDeficiencia: false,
      prazoExperienciaDias: null,
      fimPrazoExperiencia: null,
      prorrogacaoDias: null,
      fimProrrogacao: null,
      cargoId: null,
      contratoId: null,
    });
  });
});
