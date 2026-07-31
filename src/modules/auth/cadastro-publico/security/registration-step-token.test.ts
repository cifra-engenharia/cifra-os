import { describe, expect, it } from "vitest";

import { CadastroPublicoError } from "../domain/errors";
import { CadastroPublicoStepToken } from "./registration-step-token";

const funcionarioId = "11111111-1111-4111-8111-111111111111";
const consultaRequestId = "22222222-2222-4222-8222-222222222222";
const issuedAt = new Date("2026-07-30T12:00:00.000Z");
const secret = Buffer.alloc(32, 17);
const fixedIv = Buffer.alloc(12, 23);

function createToken(clock = () => issuedAt, tokenSecret = secret) {
  return new CadastroPublicoStepToken(
    () => tokenSecret,
    clock,
    () => fixedIv,
  );
}

describe("CadastroPublicoStepToken", () => {
  it("aceita vínculo válido sem expor dados no token", () => {
    const tokenService = createToken();
    const token = tokenService.emitir({ funcionarioId, consultaRequestId });

    expect(tokenService.verificar(token)).toEqual({
      versao: 1,
      funcionarioId,
      consultaRequestId,
      emitidoEm: issuedAt.getTime(),
      expiraEm: issuedAt.getTime() + 15 * 60 * 1_000,
    });
    expect(token).not.toContain(funcionarioId);
    expect(token).not.toContain(consultaRequestId);
  });

  it("rejeita token adulterado", () => {
    const tokenService = createToken();
    const token = tokenService.emitir({ funcionarioId, consultaRequestId });
    const replacement = token.endsWith("A") ? "B" : "A";
    const tampered = `${token.slice(0, -1)}${replacement}`;

    expect(() => tokenService.verificar(tampered)).toThrow(
      CadastroPublicoError,
    );
  });

  it("rejeita token expirado", () => {
    const issuer = createToken();
    const token = issuer.emitir({ funcionarioId, consultaRequestId });
    const verifier = createToken(
      () => new Date(issuedAt.getTime() + 15 * 60 * 1_000),
    );

    expect(() => verifier.verificar(token)).toThrow(CadastroPublicoError);
  });

  it("rejeita segredo com menos de 32 bytes", () => {
    const tokenService = createToken(() => issuedAt, Buffer.alloc(31, 2));

    expect(() =>
      tokenService.emitir({ funcionarioId, consultaRequestId }),
    ).toThrow(CadastroPublicoError);
  });
});
