import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";
import { createAdminCorrelation } from "./correlation";

afterEach(() => vi.restoreAllMocks());

describe("gravidade e rastreabilidade da correlação administrativa", () => {
  it("classifica sucesso, falha controlada e inesperada sem registrar o payload", async () => {
    const output = vi.spyOn(console, "info").mockImplementation(() => {});
    const correlation = createAdminCorrelation("usuarios.list");
    correlation.json({ token: "payload-secret" });
    correlation.error("Revise os dados.", 400);
    const response = correlation.privateError(new Error("provider-secret"));
    const body = await response.json();
    const events = output.mock.calls.map(([line]) =>
      JSON.parse(line as string),
    );
    expect(events.map((entry) => entry.level)).toEqual([
      "INFO",
      "INFO",
      "WARN",
      "ERROR",
    ]);
    expect(
      events.every((entry) => entry.correlationId === body.correlationId),
    ).toBe(true);
    expect(body.correlationId).toBe(response.headers.get("X-Correlation-ID"));
    expect(JSON.stringify({ events, body })).not.toMatch(
      /payload-secret|provider-secret|stack/,
    );
  });

  it.each([
    [new AuthorizationError("ACCESS_DENIED"), "WARN"],
    [new AuthorizationError("AUTHENTICATION_REQUIRED"), "WARN"],
    [new AuthorizationError("AUTHORIZATION_UNAVAILABLE"), "ERROR"],
    [new z.ZodError([]), "WARN"],
  ])(
    "classifica a falha de autorização/validação sem depender apenas do status HTTP",
    (error, level) => {
      const output = vi.spyOn(console, "info").mockImplementation(() => {});
      createAdminCorrelation("usuarios.list").privateError(error);
      expect(JSON.parse(output.mock.calls.at(-1)![0] as string).level).toBe(
        level,
      );
    },
  );
});
