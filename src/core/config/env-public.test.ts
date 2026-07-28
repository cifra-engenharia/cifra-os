import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { getPublicEnv } from "@/core/config/env-public";

const variableNames = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
] as const;

const originalValues = Object.fromEntries(
  variableNames.map((name) => [name, process.env[name]]),
);

function setValidPublicEnv() {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://projeto-teste.supabase.co";
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY =
    "chave-publicavel-exclusiva-de-teste";
}

beforeEach(() => {
  variableNames.forEach((name) => {
    delete process.env[name];
  });
});

afterAll(() => {
  variableNames.forEach((name) => {
    const originalValue = originalValues[name];

    if (originalValue === undefined) {
      delete process.env[name];
      return;
    }

    process.env[name] = originalValue;
  });
});

describe("getPublicEnv", () => {
  it("retorna o ambiente público quando as variáveis são válidas", () => {
    setValidPublicEnv();

    expect(getPublicEnv()).toEqual({
      supabaseUrl: "https://projeto-teste.supabase.co",
      supabasePublishableKey: "chave-publicavel-exclusiva-de-teste",
    });
  });

  it("rejeita uma URL pública inválida", () => {
    setValidPublicEnv();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "url-publica-invalida";

    expect(() => getPublicEnv()).toThrow("NEXT_PUBLIC_SUPABASE_URL");
  });

  it("rejeita a ausência da chave publicável", () => {
    setValidPublicEnv();
    delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

    expect(() => getPublicEnv()).toThrow(
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    );
  });

  it("não inclui valores inválidos na mensagem de erro", () => {
    const invalidUrl = "valor-sensivel-que-nao-deve-aparecer";
    const publishableKey = "chave-que-tambem-nao-deve-aparecer";

    process.env.NEXT_PUBLIC_SUPABASE_URL = invalidUrl;
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = publishableKey;

    try {
      getPublicEnv();
      throw new Error("A validação deveria ter falhado.");
    } catch (error) {
      expect(error).toBeInstanceOf(Error);
      expect((error as Error).message).not.toContain(invalidUrl);
      expect((error as Error).message).not.toContain(publishableKey);
    }
  });
});
