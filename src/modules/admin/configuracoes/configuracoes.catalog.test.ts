import { describe, expect, it } from "vitest";

import {
  CONFIGURACOES_CATALOGO,
  ConfiguracaoCatalogoError,
  SEGURANCA_CONFIGURACAO_CHAVES,
  createConfiguracaoCatalogo,
} from "./configuracoes.catalog";

const base = {
  nome: "Configuração de teste",
  descricao: "Usada para validar o catálogo.",
  modulo: "ADMIN",
  permissao: "admin.configuracoes.editar",
  aplicacao: "IMEDIATA" as const,
};

describe("catálogo tipado de configurações", () => {
  it("publica a política de segurança aprovada com limites e aplicação", () => {
    expect(
      CONFIGURACOES_CATALOGO.list().filter((item) =>
        item.chave.startsWith("admin.seguranca."),
      ),
    ).toHaveLength(6);
    expect(
      CONFIGURACOES_CATALOGO.require(
        SEGURANCA_CONFIGURACAO_CHAVES.sessaoTimeoutInatividadeMinutos,
      ),
    ).toMatchObject({
      valorPadrao: 240,
      validacao: { minimo: 30, maximo: 480 },
      aplicacao: "NOVA_SESSAO",
      permissao: "admin.configuracoes.seguranca",
      alteracaoCritica: {
        confirmacao: "SIMPLES",
        criticidadeAuditoria: "ALTA",
      },
    });
    expect(
      CONFIGURACOES_CATALOGO.require(
        SEGURANCA_CONFIGURACAO_CHAVES.senhaTamanhoMinimo,
      ),
    ).toMatchObject({ valorPadrao: 8, validacao: { minimo: 8, maximo: 32 } });
  });

  it("suporta boolean, integer, decimal, string, enum e date", () => {
    const catalogo = createConfiguracaoCatalogo([
      { ...base, chave: "teste.boolean", tipo: "BOOLEAN", valorPadrao: true },
      {
        ...base,
        chave: "teste.integer",
        tipo: "INTEGER",
        valorPadrao: 3,
        validacao: { minimo: 1, maximo: 5 },
      },
      {
        ...base,
        chave: "teste.decimal",
        tipo: "DECIMAL",
        valorPadrao: "1.50",
        validacao: { minimo: "0.50", maximo: "2.50" },
      },
      {
        ...base,
        chave: "teste.string",
        tipo: "STRING",
        valorPadrao: "abc",
        validacao: { tamanhoMinimo: 2, tamanhoMaximo: 4 },
      },
      {
        ...base,
        chave: "teste.enum",
        tipo: "ENUM",
        valorPadrao: "A",
        validacao: {
          opcoes: [
            { valor: "A", rotulo: "Opção A" },
            { valor: "B", rotulo: "Opção B" },
          ],
        },
      },
      {
        ...base,
        chave: "teste.date",
        tipo: "DATE",
        valorPadrao: "2026-09-21",
        validacao: { minimo: "2026-01-01", maximo: "2026-12-31" },
      },
    ] as const);

    expect(catalogo.parse("teste.boolean", false)).toBe(false);
    expect(catalogo.parse("teste.integer", 4)).toBe(4);
    expect(catalogo.parse("teste.decimal", "2.00")).toBe("2.00");
    expect(catalogo.parse("teste.string", "abcd")).toBe("abcd");
    expect(catalogo.parse("teste.enum", "B")).toBe("B");
    expect(catalogo.parse("teste.date", "2026-12-31")).toBe("2026-12-31");
  });

  it.each([
    ["teste.boolean", "true"],
    ["teste.integer", 2.5],
    ["teste.integer", 6],
    ["teste.decimal", "2,00"],
    ["teste.decimal", "3.00"],
    ["teste.string", "a"],
    ["teste.enum", "C"],
    ["teste.date", "21/09/2026"],
    ["teste.date", "2026-02-30"],
  ])("rejeita valor inválido para %s", (chave, valor) => {
    const catalogo = createConfiguracaoCatalogo([
      { ...base, chave: "teste.boolean", tipo: "BOOLEAN", valorPadrao: true },
      {
        ...base,
        chave: "teste.integer",
        tipo: "INTEGER",
        valorPadrao: 3,
        validacao: { minimo: 1, maximo: 5 },
      },
      {
        ...base,
        chave: "teste.decimal",
        tipo: "DECIMAL",
        valorPadrao: "1.50",
        validacao: { minimo: "0.50", maximo: "2.50" },
      },
      {
        ...base,
        chave: "teste.string",
        tipo: "STRING",
        valorPadrao: "abc",
        validacao: { tamanhoMinimo: 2, tamanhoMaximo: 4 },
      },
      {
        ...base,
        chave: "teste.enum",
        tipo: "ENUM",
        valorPadrao: "A",
        validacao: { opcoes: [{ valor: "A", rotulo: "Opção A" }] },
      },
      {
        ...base,
        chave: "teste.date",
        tipo: "DATE",
        valorPadrao: "2026-09-21",
        validacao: { minimo: "2026-01-01", maximo: "2026-12-31" },
      },
    ] as const);

    expect(() => catalogo.parse(chave, valor)).toThrow(
      ConfiguracaoCatalogoError,
    );
  });

  it("impede chave duplicada e default inválido no catálogo oficial", () => {
    expect(() =>
      createConfiguracaoCatalogo([
        { ...base, chave: "duplicada", tipo: "BOOLEAN", valorPadrao: true },
        { ...base, chave: "duplicada", tipo: "BOOLEAN", valorPadrao: false },
      ]),
    ).toThrow("Chave de configuração duplicada");

    expect(() =>
      createConfiguracaoCatalogo([
        {
          ...base,
          chave: "default.invalido",
          tipo: "INTEGER",
          valorPadrao: 10,
          validacao: { maximo: 5 },
        },
      ]),
    ).toThrow("Valor padrão inválido");
  });

  it("impede limites e opções incoerentes na definição oficial", () => {
    expect(() =>
      createConfiguracaoCatalogo([
        {
          ...base,
          chave: "limites.invertidos",
          tipo: "DATE",
          valorPadrao: "2026-06-01",
          validacao: { minimo: "2026-12-31", maximo: "2026-01-01" },
        },
      ]),
    ).toThrow("Limites inválidos");

    expect(() =>
      createConfiguracaoCatalogo([
        {
          ...base,
          chave: "enum.duplicado",
          tipo: "ENUM",
          valorPadrao: "A",
          validacao: {
            opcoes: [
              { valor: "A", rotulo: "A" },
              { valor: "A", rotulo: "A novamente" },
            ],
          },
        },
      ]),
    ).toThrow("Opções inválidas");
  });
});
