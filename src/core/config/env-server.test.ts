import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  getAppUrl,
  isBasicPortalsSignupEnabled,
  getAuthRateLimitHmacSecret,
  getAuthRegistrationStepSecret,
  getAuthTemporaryPasswordHmacSecret,
} from "@/core/config/env-server";

const variableName = "AUTH_RATE_LIMIT_HMAC_SECRET";
const registrationVariableName = "AUTH_REGISTRATION_STEP_SECRET";
const temporaryVariableName = "AUTH_TEMPORARY_PASSWORD_HMAC_SECRET";
const originalValue = process.env[variableName];
const originalRegistrationValue = process.env[registrationVariableName];
const originalTemporaryValue = process.env[temporaryVariableName];
const originalAppUrl = process.env.APP_URL;

beforeEach(() => {
  delete process.env[variableName];
  delete process.env[registrationVariableName];
  delete process.env[temporaryVariableName];
  delete process.env.APP_URL;
});

afterEach(() => vi.unstubAllEnvs());

describe("isBasicPortalsSignupEnabled", () => {
  it.each([
    ["dev", undefined, true],
    ["public", undefined, false],
    ["public", "false", false],
    ["public", "TRUE", false],
    ["public", "true", true],
    [undefined, "true", true],
    ["test", "true", false],
  ] as const)(
    "interpreta schema %s e configuração %s",
    (schema, value, expected) => {
      vi.stubEnv("DATABASE_SCHEMA", schema);
      vi.stubEnv("AUTH_CADASTRO_PORTAIS_BASICOS", value);
      expect(isBasicPortalsSignupEnabled()).toBe(expected);
    },
  );
});

afterAll(() => {
  if (originalValue === undefined) {
    delete process.env[variableName];
  } else {
    process.env[variableName] = originalValue;
  }

  if (originalRegistrationValue === undefined) {
    delete process.env[registrationVariableName];
  } else {
    process.env[registrationVariableName] = originalRegistrationValue;
  }

  if (originalTemporaryValue === undefined) {
    delete process.env[temporaryVariableName];
  } else {
    process.env[temporaryVariableName] = originalTemporaryValue;
  }

  if (originalAppUrl === undefined) {
    delete process.env.APP_URL;
  } else {
    process.env.APP_URL = originalAppUrl;
  }
});

describe("getAuthTemporaryPasswordHmacSecret", () => {
  it("exige segredo exclusivo Base64 com pelo menos 32 bytes", () => {
    process.env[temporaryVariableName] = Buffer.alloc(32, 23).toString(
      "base64",
    );
    expect(getAuthTemporaryPasswordHmacSecret()).toEqual(Buffer.alloc(32, 23));
    process.env[temporaryVariableName] = Buffer.alloc(31, 23).toString(
      "base64",
    );
    expect(() => getAuthTemporaryPasswordHmacSecret()).toThrow(
      temporaryVariableName,
    );
  });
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

describe("getAuthRegistrationStepSecret", () => {
  it("aceita segredo Base64 canônico com ao menos 32 bytes", () => {
    const secret = Buffer.alloc(32, 13);
    process.env[registrationVariableName] = secret.toString("base64");

    expect(getAuthRegistrationStepSecret()).toEqual(secret);
  });

  it("rejeita segredo inválido sem exibir seu valor", () => {
    const sensitiveValue = "segredo-de-etapa-invalido";
    process.env[registrationVariableName] = sensitiveValue;

    try {
      getAuthRegistrationStepSecret();
      throw new Error("A validação deveria ter falhado.");
    } catch (error) {
      expect(error).toBeInstanceOf(Error);
      expect((error as Error).message).toContain(registrationVariableName);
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
