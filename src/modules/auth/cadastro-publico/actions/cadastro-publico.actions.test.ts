import { describe, expect, it, vi } from "vitest";

import { executarCriacaoCadastroPublico } from "./cadastro-publico.submission";

const requestId = "33333333-3333-4333-8333-333333333333";
const credentials = {
  nome: "  Maria   Silva ",
  email: " pessoa@CIFRAENGENHARIA.COM.BR ",
  senha: "senha-de-teste",
  confirmarSenha: "senha-de-teste",
  ufLotacao: "PI",
};

function setup() {
  const orquestrar = vi.fn().mockResolvedValue({
    status: "AGUARDANDO_CONFIRMACAO_EMAIL",
  });
  return { orquestrar, requestIdFactory: () => requestId };
}

describe("cadastro público por e-mail", () => {
  it("envia o nome normalizado, e-mail normalizado, senha, lotação e id da tentativa", async () => {
    const dependencies = setup();
    await expect(
      executarCriacaoCadastroPublico(credentials, dependencies),
    ).resolves.toEqual({ status: "SUCESSO" });
    expect(dependencies.orquestrar).toHaveBeenCalledExactlyOnceWith({
      nome: "Maria Silva",
      email: "pessoa@cifraengenharia.com.br",
      senha: credentials.senha,
      ufLotacao: "PI",
      requestId,
    });
  });

  it.each([
    { nome: "" },
    { nome: "   " },
    { email: "pessoa@example.com" },
    { email: "pessoa@outra.cifraengenharia.com.br" },
    { confirmarSenha: "senha-diferente" },
    { senha: "curta", confirmarSenha: "curta" },
    { funcionarioId: "vinculo-forjado" },
    { ufLotacao: undefined },
    { ufLotacao: "BA" },
  ])("rejeita entrada inválida sem chamar o serviço (%o)", async (override) => {
    const dependencies = setup();
    await expect(
      executarCriacaoCadastroPublico(
        { ...credentials, ...override },
        dependencies,
      ),
    ).resolves.toMatchObject({ status: "ERRO" });
    expect(dependencies.orquestrar).not.toHaveBeenCalled();
  });
});
