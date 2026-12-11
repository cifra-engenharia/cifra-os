import { describe, expect, it, vi } from "vitest";

import {
  executarLogin,
  executarLogout,
  LOGIN_GENERIC_ERROR,
} from "../services/login.service";

describe("ações de login e logout", () => {
  it("usa a credencial temporária após rejeição da senha comum e restringe a sessão", async () => {
    const signInWithTemporaryPassword = vi
      .fn()
      .mockResolvedValue({ sub: "auth-id" });
    const result = await executarLogin(
      { email: "pessoa@cifraengenharia.com.br", senha: "temporaria" },
      {
        registrarUltimoLogin: vi.fn(),
        signInWithPassword: vi.fn().mockRejectedValue(new Error("rejeitada")),
        signInWithTemporaryPassword,
        resolveAccess: vi.fn().mockResolvedValue({
          status: "TROCA_SENHA_OBRIGATORIA",
          usuarioId: "usuario",
          sessionId: "sessao",
        }),
      },
    );
    expect(result).toEqual({
      status: "REDIRECIONAR",
      destino: "/trocar-senha-obrigatoria",
    });
    expect(signInWithTemporaryPassword).toHaveBeenCalledWith({
      email: "pessoa@cifraengenharia.com.br",
      senha: "temporaria",
    });
  });
  it("autentica credenciais válidas e libera a rota privada", async () => {
    const verifiedClaims = { sub: "auth-id", session_id: "session-id" };
    const signInWithPassword = vi.fn().mockResolvedValue(verifiedClaims);
    const resolveAccess = vi.fn().mockResolvedValue({
      status: "AUTORIZADO",
      usuarioId: "usuario-interno",
      tipoUsuario: "ADMIN",
    });

    await expect(
      executarLogin(
        { email: "ADMIN@cifraengenharia.com.br ", senha: "senha-segura" },
        { signInWithPassword, resolveAccess, registrarUltimoLogin: vi.fn() },
      ),
    ).resolves.toEqual({ status: "REDIRECIONAR", destino: "/portais" });

    expect(signInWithPassword).toHaveBeenCalledWith({
      email: "admin@cifraengenharia.com.br",
      senha: "senha-segura",
    });
    expect(resolveAccess).toHaveBeenCalledWith(verifiedClaims);
  });

  it("retorna mensagem genérica para credenciais inválidas", async () => {
    const providerMessage = "Invalid login for pessoa@cifraengenharia.com.br";
    const signInWithPassword = vi
      .fn()
      .mockRejectedValue(new Error(providerMessage));

    const result = await executarLogin(
      { email: "pessoa@cifraengenharia.com.br", senha: "errada" },
      {
        registrarUltimoLogin: vi.fn(),
        signInWithPassword,
        resolveAccess: vi.fn(),
      },
    );

    expect(result).toEqual({ status: "ERRO", mensagem: LOGIN_GENERIC_ERROR });
    expect(JSON.stringify(result)).not.toContain(providerMessage);
    expect(JSON.stringify(result)).not.toContain(
      "pessoa@cifraengenharia.com.br",
    );
  });

  it("direciona usuário aguardando acesso", async () => {
    const result = await executarLogin(
      { email: "pessoa@cifraengenharia.com.br", senha: "senha-segura" },
      {
        registrarUltimoLogin: vi.fn(),
        signInWithPassword: vi.fn().mockResolvedValue({ sub: "auth-id" }),
        resolveAccess: vi
          .fn()
          .mockResolvedValue({ status: "AGUARDANDO_ACESSO" }),
      },
    );

    expect(result).toEqual({
      status: "REDIRECIONAR",
      destino: "/acesso-pendente",
    });
  });

  it("bloqueia usuário inativo, inexistente ou conflitante genericamente", async () => {
    const identificadorSensivel = "auth-user-id-nao-publico";
    const result = await executarLogin(
      { email: "pessoa@cifraengenharia.com.br", senha: "senha-segura" },
      {
        registrarUltimoLogin: vi.fn(),
        signInWithPassword: vi.fn().mockResolvedValue({ sub: "auth-id" }),
        resolveAccess: vi.fn().mockResolvedValue({
          status: "BLOQUEADO",
          detalhe: identificadorSensivel,
        }),
      },
    );

    expect(result).toEqual({ status: "ERRO", mensagem: LOGIN_GENERIC_ERROR });
    expect(JSON.stringify(result)).not.toContain(identificadorSensivel);
  });

  it("revoga a sessão da aplicação antes de sair do Supabase", async () => {
    const signOutCurrent = vi.fn().mockResolvedValue(undefined);
    const revoke = vi.fn().mockResolvedValue(undefined);

    await executarLogout({ signOutCurrent }, revoke);

    expect(revoke).toHaveBeenCalledBefore(signOutCurrent);
  });

  it("ainda encerra no Supabase quando a revogação local falha", async () => {
    const signOutCurrent = vi.fn().mockResolvedValue(undefined);
    const revoke = vi.fn().mockRejectedValue(new Error("Banco indisponível"));

    await expect(executarLogout({ signOutCurrent }, revoke)).rejects.toThrow();
    expect(signOutCurrent).toHaveBeenCalledOnce();
  });

  it("logout encerra somente a sessão atual", async () => {
    const signOutCurrent = vi.fn().mockResolvedValue(undefined);

    await expect(executarLogout({ signOutCurrent })).resolves.toBeUndefined();
    expect(signOutCurrent).toHaveBeenCalledOnce();
  });
});
