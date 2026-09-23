import { describe, expect, it } from "vitest";

import { privateRouteDestination } from "./private-route";

describe("privateRouteDestination", () => {
  it("envia sessão ausente para login", () => {
    expect(privateRouteDestination({ status: "NAO_AUTENTICADO" })).toBe(
      "/login",
    );
  });

  it("envia acesso pendente para a página de espera", () => {
    expect(privateRouteDestination({ status: "AGUARDANDO_ACESSO" })).toBe(
      "/acesso-pendente",
    );
  });

  it("restringe usuário com troca de senha obrigatória", () => {
    expect(
      privateRouteDestination({
        status: "TROCA_SENHA_OBRIGATORIA",
        usuarioId: "usuario",
        sessionId: "sessao",
      }),
    ).toBe("/trocar-senha-obrigatoria");
  });

  it("mantém usuário autorizado na rota privada", () => {
    expect(
      privateRouteDestination({
        status: "AUTORIZADO",
        usuarioId: "usuario",
        tipoUsuario: "ADMIN",
        identificacao: "a***@cifraengenharia.com.br",
      }),
    ).toBeNull();
  });
});
