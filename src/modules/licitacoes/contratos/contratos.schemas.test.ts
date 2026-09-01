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
  dtEncExec: "2026-11-30",
  dtEncVigCont: "2026-12-31",
  situacao: "ATIVO",
  valorContratual: "1234.56",
  saldoEstimado: "",
  valorGarantia: "",
};

describe("schemas financeiros de Contratos", () => {
  it("recebe decimal normalizado e preserva campos opcionais vazios", () => {
    const result = createContratoSchema.parse(validCreateInput);

    expect(result.valorContratual).toBe("1234.56");
    expect(result.saldoEstimado).toBeNull();
    expect(result.valorGarantia).toBeNull();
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
