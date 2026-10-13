import { describe, expect, it } from "vitest";

import {
  createContratoSchema,
  updateContratoSchema,
} from "./contratos.schemas";

const validCreateInput = {
  codigo: "ct-001",
  nomeFantasia: "Operação Agreste",
  contrato: "Contrato 001/2026",
  clienteId: "11111111-1111-4111-8111-111111111111",
  estadoId: "22222222-2222-4222-8222-222222222222",
  gestorId: "33333333-3333-4333-8333-333333333333",
  diretorId: "44444444-4444-4444-8444-444444444444",
  dtInicioCont: "2026-01-01",
  dtInicioVigCont: "2026-01-01",
  dtEncExec: "2026-11-30",
  dtEncVigCont: "2026-12-31",
  situacao: "ATIVO",
  valorContratual: "1234.56",
  saldoEstimado: "",
  garantias: [{ valorGarantia: "" }],
};

describe("schemas financeiros de Contratos", () => {
  it("aceita cadastro vazio com situação padrão e campos nulos", () => {
    const result = createContratoSchema.parse({});
    expect(result.situacao).toBe("ATIVO");
    for (const [field, value] of Object.entries(result)) {
      if (field === "garantias") expect(value).toEqual([]);
      else if (field !== "situacao") expect(value, field).toBeNull();
    }
    expect(result).not.toHaveProperty("renovavel");
  });

  it("normaliza espaços e permite limpar código, relações e valores na edição", () => {
    const result = updateContratoSchema.parse({
      id: "55555555-5555-4555-8555-555555555555",
      versao: 1,
      codigo: "  ",
      nomeFantasia: "  ",
      clienteId: "",
      valorContratual: "",
    });
    expect(result).toMatchObject({
      codigo: null,
      nomeFantasia: null,
      clienteId: null,
      valorContratual: null,
    });
    expect(result).not.toHaveProperty("saldoEstimado");
  });

  it("valida pares preenchidos e não impõe relação entre os inícios", () => {
    expect(
      createContratoSchema.safeParse({
        dtInicioVigCont: "2026-06-01",
        dtEncVigCont: "2026-05-01",
      }).success,
    ).toBe(false);
    expect(
      createContratoSchema.safeParse({
        dtInicioCont: "2026-06-01",
        dtInicioVigCont: "2026-01-01",
      }).success,
    ).toBe(true);
    expect(
      createContratoSchema.safeParse({ dtInicioCont: "2026-02-30" }).success,
    ).toBe(false);
    expect(
      createContratoSchema.safeParse({ situacao: "INVALIDA" }).success,
    ).toBe(false);
  });
  it("recebe decimal normalizado e preserva campos opcionais vazios", () => {
    const result = createContratoSchema.parse(validCreateInput);

    expect(result.valorContratual).toBe("1234.56");
    expect(result.saldoEstimado).toBeNull();
    expect(result.garantias).toEqual([]);
  });

  it.each(["R$ 1.234,56", "invalido", "-10.00", "12345678901234567.89"])(
    "rejeita valor monetário inválido no servidor: %s",
    (valorContratual) => {
      expect(() =>
        createContratoSchema.parse({ ...validCreateInput, valorContratual }),
      ).toThrow();
    },
  );

  it("preserva campos financeiros ausentes quando a edição não pode alterá-los", () => {
    const editableValues = Object.fromEntries(
      Object.entries(validCreateInput).filter(
        ([key]) =>
          ![
            "codigo",
            "valorContratual",
            "saldoEstimado",
            "valorGarantia",
          ].includes(key),
      ),
    );
    const result = updateContratoSchema.parse({
      ...editableValues,
      id: "55555555-5555-4555-8555-555555555555",
      versao: 1,
    });

    expect(result).not.toHaveProperty("valorContratual");
    expect(result).not.toHaveProperty("saldoEstimado");
    expect(result).not.toHaveProperty("valorGarantia");
  });
});
