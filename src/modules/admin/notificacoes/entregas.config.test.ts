import { describe, expect, it } from "vitest";
import { politicaRetry, configuracaoEntrega } from "./entregas.config";

describe("configuração privada de entregas", () => {
  it.each(["notificacoes@gmail.com", "notificacoes@example.test"])(
    "usa o servidor configurado e remetente da conta autenticada por padrão: %s",
    (user) => {
      expect(
        configuracaoEntrega({
          NOTIFICACOES_EMAIL_ATIVO: "true",
          NOTIFICACOES_SMTP_HOST: "smtp.example.test",
          NOTIFICACOES_SMTP_USER: user,
          NOTIFICACOES_SMTP_PASS: "senha-app-sintetica",
          NOTIFICACOES_PROCESSAMENTO_SECRET:
            "segredo-sintetico-exclusivo-de-testes-12345",
        }),
      ).toMatchObject({
        habilitado: true,
        host: "smtp.example.test",
        user,
        from: user,
      });
    },
  );
  it("exige host explícito sem direcionar credenciais para outro provedor", () => {
    expect(() =>
      configuracaoEntrega({
        NOTIFICACOES_EMAIL_ATIVO: "true",
        NOTIFICACOES_SMTP_USER: "conta@example.test",
        NOTIFICACOES_SMTP_PASS: "senha-sintetica",
        NOTIFICACOES_PROCESSAMENTO_SECRET:
          "segredo-sintetico-exclusivo-de-testes-12345",
      }),
    ).toThrow("Configuração de notificações inválida.");
  });
  it("preserva host explícito e remetente configurado para alias autorizado", () => {
    expect(
      configuracaoEntrega({
        NOTIFICACOES_EMAIL_ATIVO: "true",
        NOTIFICACOES_SMTP_HOST: "smtp.example.test",
        NOTIFICACOES_SMTP_USER: "conta@example.test",
        NOTIFICACOES_SMTP_PASS: "senha-app-sintetica",
        NOTIFICACOES_SMTP_FROM: "alias@example.test",
        NOTIFICACOES_PROCESSAMENTO_SECRET:
          "segredo-sintetico-exclusivo-de-testes-12345",
      }),
    ).toMatchObject({ host: "smtp.example.test", from: "alias@example.test" });
  });
  it("congela três tentativas e intervalos de 5 e 15 minutos por padrão", () => {
    expect(politicaRetry({})).toEqual({
      maxTentativas: 3,
      intervalosMinutos: [5, 15],
    });
  });
  it.each([
    { NOTIFICACOES_MAX_TENTATIVAS: "0" },
    { NOTIFICACOES_MAX_TENTATIVAS: "4" },
    { NOTIFICACOES_RETRY_MINUTOS: "15,5" },
    { NOTIFICACOES_RETRY_MINUTOS: "5,61" },
    { NOTIFICACOES_RETRY_MINUTOS: "5,5" },
    { NOTIFICACOES_RETRY_MINUTOS: "5" },
  ])("recusa política inválida sem expor valores", (env) => {
    expect(() => politicaRetry(env)).toThrow(
      "Configuração de notificações inválida.",
    );
  });
  it("permite uma tentativa sem intervalos", () => {
    expect(
      politicaRetry({
        NOTIFICACOES_MAX_TENTATIVAS: "1",
        NOTIFICACOES_RETRY_MINUTOS: "",
      }),
    ).toEqual({ maxTentativas: 1, intervalosMinutos: [] });
  });
  it("desligado por padrão, sem exigir credenciais ou perder entregas", () => {
    expect(configuracaoEntrega({})).toEqual({ habilitado: false });
  });
  it("falha fechado se habilitado sem configuração SMTP", () => {
    expect(() =>
      configuracaoEntrega({ NOTIFICACOES_EMAIL_ATIVO: "true" }),
    ).toThrow("Configuração de notificações inválida.");
  });
});
