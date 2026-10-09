import { describe, expect, it } from "vitest";

import { formatCnpj, isValidCnpj, normalizeCnpj } from "./cnpj";
import { createClienteSchema, updateClienteSchema } from "./clientes.schemas";

describe("CNPJ", () => {
  it.each([
    "11222333000181",
    "11.222.333/0001-81",
    "12ABC34501DE35",
    "12.abc.345/01de-35",
  ])("valida %s", (value) => {
    expect(isValidCnpj(value)).toBe(true);
  });
  it.each([
    "",
    "00000000000000",
    "11111111111111",
    "11222333000180",
    "12ABC34501DE36",
    "12ABC34501DEAB",
    "11222333000181!",
    "11.222333/0001-81",
  ])("rejeita %s", (value) => {
    expect(isValidCnpj(value)).toBe(false);
  });
  it("normaliza e aplica máscara progressiva numérica e alfanumérica", () => {
    expect(normalizeCnpj("12.abc.345/01de-35")).toBe("12ABC34501DE35");
    expect(formatCnpj("12abc34501de35")).toBe("12.ABC.345/01DE-35");
    expect(formatCnpj("11222333000181")).toBe("11.222.333/0001-81");
    expect(formatCnpj("12a")).toBe("12.A");
  });
  it("exige na criação e diferencia omissão de remoção na edição", () => {
    expect(createClienteSchema.safeParse({ nome: "Cliente" }).success).toBe(
      false,
    );
    expect(
      createClienteSchema.safeParse({ nome: "Cliente", cnpj: "" }).success,
    ).toBe(false);
    expect(
      createClienteSchema.parse({ nome: "Cliente", cnpj: "12.abc.345/01de-35" })
        .cnpj,
    ).toBe("12ABC34501DE35");
    const edit = { id: crypto.randomUUID(), nome: "Cliente", versao: 1 };
    expect(updateClienteSchema.parse(edit)).not.toHaveProperty("cnpj");
    expect(updateClienteSchema.parse({ ...edit, cnpj: "" }).cnpj).toBeNull();
    expect(
      updateClienteSchema.safeParse({ ...edit, cnpj: "123" }).success,
    ).toBe(false);
  });
});
