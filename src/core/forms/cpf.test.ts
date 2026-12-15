import { describe, expect, it } from "vitest";

import { isValidCpf, normalizeCpfDigits } from "./cpf";

describe("cpf", () => {
  it("normaliza apenas os dígitos do CPF", () => {
    expect(normalizeCpfDigits("529.982.247-25")).toBe("52998224725");
    expect(normalizeCpfDigits("abc123def456")).toBe("123456");
  });

  it("valida CPFs válidos matematicamente com ou sem máscara", () => {
    expect(isValidCpf("52998224725")).toBe(true);
    expect(isValidCpf("529.982.247-25")).toBe(true);
    expect(isValidCpf("11144477735")).toBe(true);
    expect(isValidCpf("00000000191")).toBe(true);
  });

  it("rejeita CPFs com tamanho incorreto, dígitos repetidos ou dígito verificador inválido", () => {
    expect(isValidCpf("")).toBe(false);
    expect(isValidCpf("1234567890")).toBe(false);
    expect(isValidCpf("123456789012")).toBe(false);
    expect(isValidCpf("11111111111")).toBe(false);
    expect(isValidCpf("00000000000")).toBe(false);
    expect(isValidCpf("52998224726")).toBe(false);
    expect(isValidCpf("52998224715")).toBe(false);
  });
});
