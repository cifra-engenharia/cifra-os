import { describe, expect, it } from "vitest";
import { contratoLabel, contratoTermDays } from "./contratos.presentation";

describe("apresentação de contratos incompletos", () => {
  it("prioriza nome, código e ID sem fabricar dados", () => {
    expect(
      contratoLabel({ id: "id", nomeFantasia: "Nome", codigo: "ct" }),
    ).toBe("Nome");
    expect(contratoLabel({ id: "id", nomeFantasia: null, codigo: "ct" })).toBe(
      "ct",
    );
    expect(contratoLabel({ id: "id", nomeFantasia: null, codigo: null })).toBe(
      "Contrato sem identificação — id",
    );
  });
  it("calcula dias inclusivos somente com as duas datas", () => {
    expect(contratoTermDays("2026-01-01", "2026-01-31")).toBe(31);
    expect(contratoTermDays("2026-01-01", "2026-01-01")).toBe(1);
    expect(contratoTermDays(null, "2026-01-31")).toBeNull();
    expect(contratoTermDays("2026-01-01", null)).toBeNull();
  });
});
