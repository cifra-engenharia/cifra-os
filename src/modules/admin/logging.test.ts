import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createAdminLogger, getAdminDiagnosticCode } from "./logging";

const correlationId = "4bf98048-e645-4ca7-8678-612819d98a93";
const prohibited = {
  password: "password-value",
  senha: "senha-value",
  temporaryPassword: "temporary-value",
  senhaTemporaria: "temporaria-value",
  access_token: "token-value",
  cookie: "cookie-value",
  sessionId: "session-value",
  apiKey: "apikey-value",
  secret: "secret-value",
  hmac: "hmac-value",
  privateKey: "privatekey-value",
  salt: "salt-value",
};

describe("logging técnico administrativo", () => {
  const output = vi.spyOn(console, "info").mockImplementation(() => {});
  beforeEach(() => output.mockClear());
  afterEach(() => vi.unstubAllEnvs());
  const logger = () => createAdminLogger("usuarios.create", correlationId);
  const entries = () =>
    output.mock.calls.map(([line]) => JSON.parse(line as string));

  it("identifica a leitura do dashboard sem registrar os dados do painel", () => {
    createAdminLogger("dashboard.read", correlationId).log(
      "INFO",
      "completed",
      200,
      {
        usuarios: [{ email: "nao-registrar@cifraengenharia.com.br" }],
        pendencias: ["conteudo-privado"],
      },
    );
    expect(entries()[0]).toMatchObject({
      operation: "dashboard.read",
      correlationId,
      outcome: "completed",
    });
    expect(JSON.stringify(entries())).not.toMatch(
      /nao-registrar|conteudo-privado/,
    );
  });

  it("limita diagnóstico de entrega a etapa e código conhecidos sem mensagem ou metadados", () => {
    const error = Object.assign(new Error("password-value"), {
      code: "ENOENT",
      path: "/secret-value/logo.png",
      ...prohibited,
    });
    createAdminLogger("notificacoes.processar", correlationId).log(
      "ERROR",
      "failed",
      503,
      { stage: "runtime", error },
    );
    expect(entries()[0].context).toEqual({
      stage: "runtime",
      error: { type: "Error", code: "ENOENT" },
    });
    expect(JSON.stringify(entries())).not.toMatch(
      /password-value|secret-value|logo.png|token-value/,
    );
    output.mockClear();
    logger().log("ERROR", "failed", 503, { stage: "runtime", error });
    expect(entries()[0].context).toEqual({ error: { type: "Error" } });
  });

  it("descarta etapas/códigos arbitrários e não executa getters do diagnóstico", () => {
    const getter = vi.fn(() => "ENOENT");
    const error = Object.defineProperty(new Error("password-value"), "code", {
      get: getter,
    });
    createAdminLogger("notificacoes.processar", correlationId).log(
      "ERROR",
      "failed",
      503,
      { stage: "secret-value", error, code: "token-value" },
    );
    expect(entries()[0].context).toEqual({ error: { type: "Error" } });
    expect(getAdminDiagnosticCode(error)).toBeUndefined();
    expect(getter).not.toHaveBeenCalled();
  });

  it("extrai somente código próprio permitido, sem preservar erro bruto ou causas", () => {
    expect(
      getAdminDiagnosticCode({ code: "P2028", message: "secret-value" }),
    ).toBe("P2028");
    expect(getAdminDiagnosticCode({ code: "secret-value" })).toBeUndefined();
    expect(
      getAdminDiagnosticCode(Object.create({ code: "P2028" })),
    ).toBeUndefined();
  });

  it.each(["notificacoes.list", "notificacoes.count", "notificacoes.update"])(
    "registra %s sem dados do aviso",
    (operation) => {
      createAdminLogger(operation, correlationId).log(
        "INFO",
        "completed",
        200,
        {
          titulo: "titulo-privado",
          conteudo: "conteudo-privado",
          destinatarioId: "destinatario-privado",
        },
      );
      expect(entries()[0]).toMatchObject({ operation, correlationId });
      expect(JSON.stringify(entries())).not.toContain("privado");
    },
  );

  it.each(["usuarios.status.read", "usuarios.status.save"])(
    "registra a operação controlada %s sem motivo ou payload",
    (operation) => {
      createAdminLogger(operation, correlationId).log(
        "INFO",
        "completed",
        200,
        {
          motivo: "texto privado",
          body: { revogarSessoes: true },
        },
      );
      expect(entries()[0]).toMatchObject({ operation, correlationId });
      expect(JSON.stringify(entries())).not.toMatch(
        /texto privado|revogarSessoes/,
      );
    },
  );

  it("emite JSON em stdout com os quatro níveis e a mesma correlação", () => {
    for (const level of ["INFO", "WARN", "ERROR", "CRITICAL"] as const) {
      logger().log(level, "failed", 500);
    }
    expect(entries().map((entry) => entry.level)).toEqual([
      "INFO",
      "WARN",
      "ERROR",
      "CRITICAL",
    ]);
    for (const entry of entries()) {
      expect(entry).toMatchObject({
        event: "admin.operation",
        operation: "usuarios.create",
        correlationId,
      });
      expect(Number.isNaN(Date.parse(entry.timestamp))).toBe(false);
    }
  });

  it("projeta apenas campos permitidos, removendo credenciais em objetos, listas e erros", () => {
    const error = Object.assign(
      new Error("provider password-value token-value"),
      prohibited,
      {
        cause: { ...prohibited, email: "ana@cifraengenharia.com.br" },
      },
    );
    logger().log("ERROR", "failed", 500, {
      ...prohibited,
      cpf: "123.456.789-09",
      email: "ana@cifraengenharia.com.br",
      context: {
        ...prohibited,
        cpf: "12345678909",
        items: [{ ...prohibited, email: "ana@cifraengenharia.com.br" }, error],
      },
      error,
      message: "Bearer token-value",
      before: prohibited,
      after: prohibited,
      operation: "forged",
      correlationId: "forged",
      level: "INFO",
    });
    const serialized = JSON.stringify(entries());
    for (const value of Object.values(prohibited))
      expect(serialized).not.toContain(value);
    expect(serialized).not.toContain("ana@cifraengenharia.com.br");
    expect(serialized).not.toContain("12345678909");
    expect(serialized).not.toContain("123.456.789-09");
    expect(serialized).not.toContain("forged");
    expect(entries()[0].context).toMatchObject({
      cpf: "***.***.***-**",
      email: "[EMAIL_MASCARADO]",
      error: { type: "Error" },
    });
    expect(entries()[0].context.context.items[0].email).toBe(
      "[EMAIL_MASCARADO]",
    );
  });

  it("não executa getters ou toJSON e limita ciclos e profundidade", () => {
    const getter = vi.fn(() => {
      throw new Error("secret-value");
    });
    const context: Record<string, unknown> = { toJSON: getter };
    Object.defineProperty(context, "email", { get: getter, enumerable: true });
    context.context = context;
    logger().log("INFO", "completed", 200, context);
    expect(getter).not.toHaveBeenCalled();
    expect(entries()[0].context).toEqual({});
  });

  it("não registra valores arbitrários nos campos escalares ou nomes de operação", () => {
    createAdminLogger("secret-value\nforged", correlationId).log(
      "INFO",
      "completed",
      200,
      {
        status: "token-value",
        durationMs: "cookie-value",
        email: { secret: "secret-value" },
        cpf: "password-value",
      },
    );
    expect(JSON.stringify(entries())).not.toMatch(
      /secret-value|token-value|cookie-value|password-value|forged/,
    );
    expect(entries()[0].operation).toBe("unknown");
  });

  it("omite stack por padrão, inclusive causas aninhadas", () => {
    const error = new Error("secret-value", {
      cause: new Error("token-value"),
    });
    logger().log("ERROR", "failed", 500, { error });
    expect(JSON.stringify(entries())).not.toMatch(
      /stack|secret-value|token-value/,
    );
  });

  it("não executa stack getter customizado mesmo no ambiente técnico", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("ADMIN_LOG_STACK_TRACES", "true");
    const getter = vi.fn(() => {
      throw new Error("secret-value");
    });
    const error = new Error("secret-value");
    Object.defineProperty(error, "stack", { get: getter });
    logger().log("ERROR", "failed", 500, { error });
    expect(getter).not.toHaveBeenCalled();
    expect(entries()[0].context.error).toEqual({ type: "Error" });
  });

  it("exige ambiente técnico explícito e projeta somente posições numéricas do stack", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("ADMIN_LOG_STACK_TRACES", "true");
    const error = new Error("password-value");
    error.stack =
      "Error: password-value\n    at token-value (/secret-value/source.ts:21:8)\n    at cookie-value (/session-value/app.ts:34:2)";
    logger().log("ERROR", "failed", 500, { error });
    expect(entries()[0].context.error.stack).toEqual([
      { line: 21, column: 8 },
      { line: 34, column: 2 },
    ]);
    expect(JSON.stringify(entries())).not.toMatch(
      /password-value|token-value|secret-value|cookie-value|session-value/,
    );
    output.mockClear();
    vi.stubEnv("NODE_ENV", "production");
    logger().log("ERROR", "failed", 500, { error });
    expect(entries()[0].context.error).not.toHaveProperty("stack");
  });
});
