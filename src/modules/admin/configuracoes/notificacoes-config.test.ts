import { describe, expect, it, vi } from "vitest";
import { CONFIGURACOES_CATALOGO } from "./configuracoes.catalog";
import { ConfiguracaoService } from "./configuracoes.service";

const chave = "admin.notificacoes.rh.destinatarios_email";
describe("lista corporativa de notificações", () => {
  it("rejeita escrita direta no service por regular antes da persistência", async () => {
    const withTransaction = vi.fn();
    const service = new ConfiguracaoService(
      CONFIGURACOES_CATALOGO,
      { findManyByKeys: vi.fn(), withTransaction },
      async () => {
        throw new Error("negado");
      },
    );
    await expect(
      service.update(
        { chave, valor: "", versao: null },
        { usuarioId: "regular", requestId: "request" },
      ),
    ).rejects.toThrow("negado");
    expect(withTransaction).not.toHaveBeenCalled();
  });
  it("publica lista vazia, exclusiva do Admin e aplicada na próxima operação", () => {
    expect(CONFIGURACOES_CATALOGO.require(chave)).toMatchObject({
      tipo: "STRING",
      valorPadrao: "",
      somenteAdmin: true,
      aplicacao: "PROXIMA_OPERACAO",
    });
  });
  it("normaliza linhas, ponto e vírgula, caixa e duplicados", () => {
    expect(
      CONFIGURACOES_CATALOGO.parse(
        chave,
        " RH@CIFRAENGENHARIA.COM.BR;dp@cifraengenharia.com.br\nRH@cifraengenharia.com.br ",
      ),
    ).toBe("rh@cifraengenharia.com.br\ndp@cifraengenharia.com.br");
    expect(CONFIGURACOES_CATALOGO.parse(chave, " \n; ")).toBe("");
  });
  it.each([
    "a@example.com",
    "a@sub.cifraengenharia.com.br",
    "a@cifraengenharia.com.br.evil.test",
    "nome <a@cifraengenharia.com.br>",
    "a@cifraengenharia.com.br,b@cifraengenharia.com.br",
    "a\rb@cifraengenharia.com.br",
    "inválido",
  ])("rejeita endereço inválido: %s", (value) => {
    expect(() => CONFIGURACOES_CATALOGO.parse(chave, value)).toThrow();
  });
});
