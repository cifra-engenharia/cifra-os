import { describe, expect, it } from "vitest";

import type { FuncionarioListRecord } from "./funcionarios.repository";
import {
  presentFuncionario,
  presentFuncionarioReferences,
} from "./funcionarios.presentation";

describe("apresentação de contratos no RH", () => {
  it("usa código ou ID quando o contrato não tem nome", () => {
    const result = presentFuncionarioReferences({
      cargos: [],
      contratos: [
        { id: "a", codigo: "ct-a", nomeFantasia: null, contrato: null },
        { id: "b", codigo: null, nomeFantasia: null, contrato: null },
      ],
    });
    expect(result.contratos.map((item) => item.nome)).toEqual([
      "ct-a",
      "Contrato sem identificação — b",
    ]);
  });
  it("usa o nome fantasia como rótulo das referências de contratos", () => {
    const references = {
      cargos: [],
      contratos: [
        {
          id: crypto.randomUUID(),
          codigo: "ctr-001",
          contrato: "Contrato Administrativo nº 001/2026",
          nomeFantasia: "Obra Recife",
        },
      ],
    };

    expect(presentFuncionarioReferences(references).contratos).toEqual([
      {
        id: references.contratos[0].id,
        codigo: "ctr-001",
        nome: "Obra Recife",
      },
    ]);
  });

  it("usa o nome fantasia no contrato vinculado ao funcionário", () => {
    const employee = {
      id: crypto.randomUUID(),
      nome: "Maria da Silva",
      cpf: "12345678901",
      logradouro: null,
      endereco: null,
      bairro: null,
      cidade: null,
      telefone: null,
      celular: null,
      cep: "50000000",
      sexo: "FEMININO",
      possuiDeficiencia: false,
      dataNascimento: new Date("1990-01-10T00:00:00.000Z"),
      versao: 1,
      vinculos: [
        {
          id: crypto.randomUUID(),
          codigo: "FUN-001",
          dataAdmissao: new Date("2026-01-10T00:00:00.000Z"),
          dataDesligamento: null,
          prazoExperienciaDias: null,
          fimPrazoExperiencia: null,
          prorrogacaoDias: null,
          fimProrrogacao: null,
          versao: 1,
          movimentacoes: [
            {
              inicioEm: new Date("2026-01-10T12:00:00.000Z"),
              fimEm: null,
              origem: "MANUAL",
              cargo: null,
              contrato: {
                id: crypto.randomUUID(),
                codigo: "ctr-001",
                contrato: "Contrato Administrativo nº 001/2026",
                nomeFantasia: "Obra Recife",
                ativo: true,
              },
            },
          ],
        },
      ],
    } as unknown as FuncionarioListRecord;

    expect(
      presentFuncionario(employee).vinculos[0].movimentacoes[0].contrato,
    ).toMatchObject({ nome: "Obra Recife" });
  });
});
