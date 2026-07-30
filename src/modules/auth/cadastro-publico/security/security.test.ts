import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";

import { CadastroPublicoError } from "../domain/errors";
import { CadastroPublicoHmac } from "./hmac";
import {
  maskEmployeeName,
  normalizeCorporateEmail,
  normalizeCpf,
  normalizeIp,
} from "./normalization";

const secret = Buffer.alloc(32, 11);
const hmac = new CadastroPublicoHmac(() => secret);

describe("normalização do cadastro público", () => {
  it("normaliza CPF removendo caracteres não numéricos", () => {
    expect(normalizeCpf("123.456.789-01")).toBe("12345678901");
  });

  it("rejeita CPF que não resulte em 11 dígitos", () => {
    expect(() => normalizeCpf("123.456.789")).toThrow(CadastroPublicoError);
  });

  it("normaliza IPv4, IPv6 e IPv4 mapeado em IPv6", () => {
    expect(normalizeIp(" 192.0.2.10 ")).toBe("192.0.2.10");
    expect(normalizeIp("2001:0db8:0:0:0:0:0:1")).toBe("2001:db8::1");
    expect(normalizeIp("::ffff:192.0.2.128")).toBe("192.0.2.128");
  });

  it("rejeita IP ausente ou inválido sem revelar o valor", () => {
    const invalidIp = "ip-interno-sensivel";

    for (const value of ["", invalidIp]) {
      try {
        normalizeIp(value);
        throw new Error("A validação deveria ter falhado.");
      } catch (error) {
        expect(error).toBeInstanceOf(CadastroPublicoError);
        if (value.length > 0) {
          expect((error as Error).message).not.toContain(value);
        }
      }
    }
  });

  it("normaliza somente e-mail corporativo", () => {
    expect(normalizeCorporateEmail(" Danilo@CIFRAENGENHARIA.COM.BR ")).toBe(
      "danilo@cifraengenharia.com.br",
    );
    expect(() => normalizeCorporateEmail("danilo@example.com")).toThrow(
      CadastroPublicoError,
    );
  });

  it("mascara nomes no formato aprovado", () => {
    expect(maskEmployeeName("Danilo Souza Brun")).toBe("Danilo S. B.");
    expect(maskEmployeeName("Danilo")).toBe("Danilo");
  });
});

describe("HMAC do cadastro público", () => {
  it("gera HMAC SHA-256 determinístico em hexadecimal lowercase", () => {
    const first = hmac.hashCpf("123.456.789-01");
    const second = hmac.hashCpf("12345678901");

    expect(first).toEqual(second);
    expect(first.hmac).toMatch(/^[0-9a-f]{64}$/);
  });

  it("separa obrigatoriamente os domínios ip: e cpf:", () => {
    const ipResult = hmac.hashIp("192.0.2.10");
    const cpfResult = hmac.hashCpf("12345678901");
    const expectedIp = createHmac("sha256", secret)
      .update("ip:192.0.2.10")
      .digest("hex");
    const expectedCpf = createHmac("sha256", secret)
      .update("cpf:12345678901")
      .digest("hex");

    expect(ipResult.hmac).toBe(expectedIp);
    expect(cpfResult.hmac).toBe(expectedCpf);
    expect(ipResult.hmac).not.toBe(cpfResult.hmac);
  });
});
