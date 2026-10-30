import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  generateLink: vi.fn(),
  getUserById: vi.fn(),
  verifyOtp: vi.fn(),
  getClaims: vi.fn(),
  signOut: vi.fn(),
  adminFetcher: vi.fn(),
  serverFetcher: vi.fn(),
}));

vi.mock("@/core/supabase/admin", () => ({
  createSupabaseAdminClient: (fetcher?: typeof fetch) => {
    mocks.adminFetcher(fetcher);
    return {
      auth: {
        admin: {
          generateLink: mocks.generateLink,
          getUserById: mocks.getUserById,
        },
      },
    };
  },
}));
vi.mock("@/core/supabase/server", () => ({
  createSupabaseServerClient: async (fetcher?: typeof fetch) => {
    mocks.serverFetcher(fetcher);
    return {
      auth: {
        verifyOtp: mocks.verifyOtp,
        getClaims: mocks.getClaims,
        signOut: mocks.signOut,
      },
    };
  },
}));

import { authenticateWithTemporaryPassword } from "./temporary-password.auth.gateway";

beforeEach(() => {
  vi.resetAllMocks();
  mocks.getUserById.mockResolvedValue({
    data: { user: { id: "auth-user", email: "pessoa@cifraengenharia.com.br" } },
    error: null,
  });
  mocks.generateLink.mockResolvedValue({
    data: {
      user: { id: "auth-user" },
      properties: { hashed_token: "token-hash" },
    },
    error: null,
  });
  mocks.verifyOtp.mockResolvedValue({
    data: {
      user: { id: "auth-user" },
      session: { access_token: "access-token" },
    },
    error: null,
  });
  mocks.getClaims.mockResolvedValue({
    data: { claims: { sub: "auth-user" } },
    error: null,
  });
  mocks.signOut.mockResolvedValue({ error: null });
});

describe("authenticateWithTemporaryPassword", () => {
  it("propaga o fetch limitado da candidatura a todos os clientes usados para criar a sessão", async () => {
    const fetcher = vi.fn();
    await authenticateWithTemporaryPassword(
      { authUserId: "auth-user", email: "pessoa@cifraengenharia.com.br" },
      fetcher,
    );
    expect(mocks.adminFetcher).toHaveBeenCalledWith(fetcher);
    expect(mocks.serverFetcher).toHaveBeenCalledWith(fetcher);
  });
  it("gera link sem envio e verifica o token imediatamente no servidor", async () => {
    await expect(
      authenticateWithTemporaryPassword({
        authUserId: "auth-user",
        email: "pessoa@cifraengenharia.com.br",
      }),
    ).resolves.toEqual({ sub: "auth-user" });
    expect(mocks.generateLink).toHaveBeenCalledWith({
      type: "magiclink",
      email: "pessoa@cifraengenharia.com.br",
    });
    expect(mocks.getUserById).toHaveBeenCalledWith("auth-user");
    expect(mocks.verifyOtp).toHaveBeenCalledWith({
      token_hash: "token-hash",
      type: "magiclink",
    });
    expect(mocks.getClaims).toHaveBeenCalledWith("access-token");
  });

  it("rejeita identidade Auth diferente sem verificar o token", async () => {
    mocks.generateLink.mockResolvedValue({
      data: {
        user: { id: "outra" },
        properties: { hashed_token: "token-hash" },
      },
      error: null,
    });
    await expect(
      authenticateWithTemporaryPassword({
        authUserId: "auth-user",
        email: "pessoa@cifraengenharia.com.br",
      }),
    ).rejects.toThrow();
    expect(mocks.verifyOtp).not.toHaveBeenCalled();
  });

  it("encerra a sessão local se a verificação retornar outra identidade", async () => {
    mocks.verifyOtp.mockResolvedValue({
      data: {
        user: { id: "outra" },
        session: { access_token: "access-token" },
      },
      error: null,
    });
    await expect(
      authenticateWithTemporaryPassword({
        authUserId: "auth-user",
        email: "pessoa@cifraengenharia.com.br",
      }),
    ).rejects.toThrow();
    expect(mocks.signOut).toHaveBeenCalledWith({ scope: "local" });
  });
});
