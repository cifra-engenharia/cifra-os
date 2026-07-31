import { describe, expect, it } from "vitest";

import { CadastroPublicoError } from "../domain/errors";
import { extractCadastroPublicoRequestIp } from "./request-ip";

describe("extractCadastroPublicoRequestIp", () => {
  it("prioriza o header confiável da plataforma", () => {
    const headers = new Headers({
      "x-vercel-forwarded-for": "198.51.100.15",
      "x-forwarded-for": "203.0.113.10",
      "x-real-ip": "192.0.2.8",
    });

    expect(extractCadastroPublicoRequestIp(headers)).toBe("198.51.100.15");
  });

  it("usa somente o primeiro IP de x-forwarded-for", () => {
    const headers = new Headers({
      "x-forwarded-for": "203.0.113.10, 10.0.0.5, 10.0.0.6",
    });

    expect(extractCadastroPublicoRequestIp(headers)).toBe("203.0.113.10");
  });

  it("usa x-real-ip quando os anteriores não existem", () => {
    const headers = new Headers({ "x-real-ip": "::1" });

    expect(extractCadastroPublicoRequestIp(headers)).toBe("::1");
  });

  it("falha de forma fechada quando o IP está ausente ou inválido", () => {
    expect(() => extractCadastroPublicoRequestIp(new Headers())).toThrow(
      CadastroPublicoError,
    );
    expect(() =>
      extractCadastroPublicoRequestIp(
        new Headers({ "x-forwarded-for": "ip-interno-invalido" }),
      ),
    ).toThrow(CadastroPublicoError);
  });
});
