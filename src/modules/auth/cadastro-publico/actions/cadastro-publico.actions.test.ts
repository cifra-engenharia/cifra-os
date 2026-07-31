import { describe, expect, it, vi } from "vitest";

import { CadastroPublicoStepToken } from "../security/registration-step-token";
import {
  executarConsultaCadastroPublico,
  executarCriacaoCadastroPublico,
} from "./cadastro-publico.actions";

const funcionarioId = "11111111-1111-4111-8111-111111111111";
const consultaRequestId = "22222222-2222-4222-8222-222222222222";
const cadastroRequestId = "33333333-3333-4333-8333-333333333333";
const secret = Buffer.alloc(32, 29);
const now = new Date("2026-07-30T12:00:00.000Z");

function createStepToken() {
  return new CadastroPublicoStepToken(
    () => secret,
    () => now,
    () => Buffer.alloc(12, 31),
  );
}

async function createValidTemporaryLink() {
  const result = await executarConsultaCadastroPublico(
    { cpf: "123.456.789-01" },
    {
      headers: new Headers({ "x-forwarded-for": "203.0.113.10" }),
      consultar: vi.fn().mockResolvedValue({
        status: "ELEGIVEL",
        funcionarioId,
        nomeMascarado: "Danilo S. B.",
      }),
      stepToken: createStepToken(),
      requestIdFactory: () => consultaRequestId,
    },
  );

  if (result.status !== "ELEGIVEL") {
    throw new Error("A consulta deveria ser elegível.");
  }

  return result.vinculoTemporario;
}

describe("consulta pública de funcionário", () => {
  it("normaliza CPF formatado, extrai IP e não retorna IDs internos", async () => {
    const consultar = vi.fn().mockResolvedValue({
      status: "ELEGIVEL",
      funcionarioId,
      nomeMascarado: "Danilo S. B.",
    });

    const result = await executarConsultaCadastroPublico(
      { cpf: "123.456.789-01" },
      {
        headers: new Headers({
          "x-forwarded-for": "203.0.113.10, 10.0.0.1",
        }),
        consultar,
        stepToken: createStepToken(),
        requestIdFactory: () => consultaRequestId,
      },
    );

    expect(consultar).toHaveBeenCalledWith({
      cpf: "12345678901",
      ip: "203.0.113.10",
      requestId: consultaRequestId,
    });
    expect(result).toMatchObject({
      status: "ELEGIVEL",
      nomeMascarado: "Danilo S. B.",
    });
    expect(JSON.stringify(result)).not.toContain(funcionarioId);
    expect(JSON.stringify(result)).not.toContain("12345678901");
  });

  it.each([
    [{ cpf: "123" }, new Headers({ "x-real-ip": "127.0.0.1" })],
    [{ cpf: "123.456.789-01" }, new Headers()],
  ])(
    "converte entrada inválida em resposta genérica",
    async (input, headers) => {
      const sensitiveInternalError = "funcionario_id interno divergente";
      const result = await executarConsultaCadastroPublico(input, {
        headers,
        consultar: vi.fn().mockRejectedValue(new Error(sensitiveInternalError)),
        stepToken: createStepToken(),
        requestIdFactory: () => consultaRequestId,
      });

      expect(result).toEqual({
        status: "ERRO",
        mensagem:
          "Não foi possível continuar o cadastro. Confira os dados ou procure o setor responsável.",
      });
      expect(JSON.stringify(result)).not.toContain(sensitiveInternalError);
    },
  );
});

describe("criação pública de cadastro", () => {
  it("valida o vínculo e delega dados normalizados à orquestração", async () => {
    const vinculoTemporario = await createValidTemporaryLink();
    const orquestrar = vi.fn().mockResolvedValue({
      status: "AGUARDANDO_CONFIRMACAO_EMAIL",
    });

    const result = await executarCriacaoCadastroPublico(
      {
        vinculoTemporario,
        email: " DANILO@CIFRAENGENHARIA.COM.BR ",
        senha: "senha-secreta",
        confirmarSenha: "senha-secreta",
      },
      {
        orquestrar,
        stepToken: createStepToken(),
        requestIdFactory: () => cadastroRequestId,
      },
    );

    expect(result).toEqual({ status: "SUCESSO" });
    expect(orquestrar).toHaveBeenCalledWith({
      funcionarioId,
      email: "danilo@cifraengenharia.com.br",
      senha: "senha-secreta",
      requestId: cadastroRequestId,
    });
  });

  it.each([
    {
      email: "danilo@example.com",
      senha: "senha-secreta",
      confirmarSenha: "senha-secreta",
    },
    {
      email: "danilo@cifraengenharia.com.br",
      senha: "1234567",
      confirmarSenha: "1234567",
    },
    {
      email: "danilo@cifraengenharia.com.br",
      senha: "senha-secreta",
      confirmarSenha: "senha-diferente",
    },
  ])(
    "rejeita credenciais inválidas antes de orquestrar",
    async (credentials) => {
      const orquestrar = vi.fn();
      const result = await executarCriacaoCadastroPublico(
        {
          vinculoTemporario: await createValidTemporaryLink(),
          ...credentials,
        },
        {
          orquestrar,
          stepToken: createStepToken(),
          requestIdFactory: () => cadastroRequestId,
        },
      );

      expect(result.status).toBe("ERRO");
      expect(orquestrar).not.toHaveBeenCalled();
    },
  );

  it("não retorna senha nem erro interno ao navegador", async () => {
    const password = "senha-super-secreta";
    const providerError = "erro bruto do Supabase";
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await executarCriacaoCadastroPublico(
      {
        vinculoTemporario: await createValidTemporaryLink(),
        email: "danilo@cifraengenharia.com.br",
        senha: password,
        confirmarSenha: password,
      },
      {
        orquestrar: vi.fn().mockRejectedValue(new Error(providerError)),
        stepToken: createStepToken(),
        requestIdFactory: () => cadastroRequestId,
      },
    );
    const serialized = JSON.stringify(result);

    expect(result.status).toBe("ERRO");
    expect(serialized).not.toContain(password);
    expect(serialized).not.toContain(providerError);
    expect(consoleSpy).not.toHaveBeenCalled();
    consoleSpy.mockRestore();
  });
});
