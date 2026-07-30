import { afterAll, beforeEach, describe, expect, it } from "vitest";

import {
  getAppUrl,
  getAuthRateLimitHmacSecret,
} from "@/core/config/env-server";

const variableName = "AUTH_RATE_LIMIT_HMAC_SECRET";
const originalValue = process.env[variableName];
const originalAppUrl = process.env.APP_URL;

beforeEach(() => {
  delete process.env[variableName];
  delete process.env.APP_URL;
});

afterAll(() => {
  if (originalValue === undefined) {
    delete process.env[variableName];
  } else {
    process.env[variableName] = originalValue;
  }

  if (originalAppUrl === undefined) {
    delete process.env.APP_URL;
  } else {
    process.env.APP_URL = originalAppUrl;
  }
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

describe("getAppUrl", () => {
  it("aceita HTTP e HTTPS e remove a barra final", () => {
    process.env.APP_URL = " https://erp.cifraengenharia.com.br/ ";
    expect(getAppUrl()).toBe("https://erp.cifraengenharia.com.br");

    process.env.APP_URL = "http://localhost:3000///";
    expect(getAppUrl()).toBe("http://localhost:3000");
  });

  it.each([
    "ftp://erp.cifraengenharia.com.br",
    "https://usuario:senha@erp.cifraengenharia.com.br",
    "url-invalida",
  ])("rejeita APP_URL inválida sem exibir o valor", (sensitiveValue) => {
    process.env.APP_URL = sensitiveValue;

    try {
      getAppUrl();
      throw new Error("A validação deveria ter falhado.");
    } catch (error) {
      expect(error).toBeInstanceOf(Error);
      expect((error as Error).message).toContain("APP_URL");
      expect((error as Error).message).not.toContain(sensitiveValue);
    }
  });
});
