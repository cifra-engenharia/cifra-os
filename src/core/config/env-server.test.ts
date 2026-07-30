import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { getAuthRateLimitHmacSecret } from "@/core/config/env-server";

const variableName = "AUTH_RATE_LIMIT_HMAC_SECRET";
const originalValue = process.env[variableName];

beforeEach(() => {
  delete process.env[variableName];
});

afterAll(() => {
  if (originalValue === undefined) {
    delete process.env[variableName];
    return;
  }

  process.env[variableName] = originalValue;
});

describe("getAuthRateLimitHmacSecret", () => {
  it("aceita segredo Base64 com ao menos 32 bytes", () => {
    const secret = Buffer.alloc(32, 7);

    process.env[variableName] = secret.toString("base64");

    expect(getAuthRateLimitHmacSecret()).toEqual(secret);
  });

  it("rejeita valor que não seja Base64 canônico", () => {
    process.env[variableName] = "valor-que-nao-e-base64";

    expect(() => getAuthRateLimitHmacSecret()).toThrow(variableName);
  });

  it("rejeita segredo com menos de 32 bytes", () => {
    process.env[variableName] = Buffer.alloc(31, 3).toString("base64");

    expect(() => getAuthRateLimitHmacSecret()).toThrow(variableName);
  });

  it("não inclui o segredo inválido na mensagem", () => {
    const sensitiveValue = "segredo-invalido-que-nao-pode-vazar";

    process.env[variableName] = sensitiveValue;

    try {
      getAuthRateLimitHmacSecret();
      throw new Error("A validação deveria ter falhado.");
    } catch (error) {
      expect(error).toBeInstanceOf(Error);
      expect((error as Error).message).toContain(variableName);
      expect((error as Error).message).not.toContain(sensitiveValue);
    }
  });
});
