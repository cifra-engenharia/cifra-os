import { describe, expect, it, vi } from "vitest";

import {
  SessionAuthOperationError,
  SupabaseSessionAuthGateway,
} from "./session-auth.gateway";

function createClient() {
  return {
    auth: {
      signInWithPassword: vi.fn().mockResolvedValue({
        data: { session: { access_token: "access-token" } },
        error: null,
      }),
      getClaims: vi.fn().mockResolvedValue({
        data: { claims: { sub: "auth-id" } },
        error: null,
      }),
      getSession: vi.fn(),
      signOut: vi.fn().mockResolvedValue({ error: null }),
    },
  };
}

describe("SupabaseSessionAuthGateway", () => {
  it("autentica com e-mail e senha sem expor a credencial", async () => {
    const client = createClient();
    const gateway = new SupabaseSessionAuthGateway(client);

    await expect(
      gateway.signInWithPassword({
        email: "pessoa@cifraengenharia.com.br",
        senha: "senha-segura",
      }),
    ).resolves.toEqual({ sub: "auth-id" });

    expect(client.auth.signInWithPassword).toHaveBeenCalledWith({
      email: "pessoa@cifraengenharia.com.br",
      password: "senha-segura",
    });
    expect(client.auth.getClaims).toHaveBeenCalledWith("access-token");
  });

  it("valida a identidade com getClaims e nunca usa getSession", async () => {
    const client = createClient();
    const gateway = new SupabaseSessionAuthGateway(client);

    await expect(gateway.getClaims()).resolves.toEqual({ sub: "auth-id" });
    expect(client.auth.getClaims).toHaveBeenCalledOnce();
    expect(client.auth.getSession).not.toHaveBeenCalled();
  });

  it("encerra somente a sessão atual", async () => {
    const client = createClient();
    const gateway = new SupabaseSessionAuthGateway(client);

    await gateway.signOutCurrent();

    expect(client.auth.signOut).toHaveBeenCalledWith({ scope: "local" });
  });

  it("converte mensagens brutas do provedor em erro controlado", async () => {
    const client = createClient();
    const providerMessage = "Invalid login for secret@example.com";
    client.auth.signInWithPassword.mockResolvedValue({
      error: new Error(providerMessage),
    });
    const gateway = new SupabaseSessionAuthGateway(client);

    const error = await gateway
      .signInWithPassword({ email: "secret@example.com", senha: "segredo" })
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(SessionAuthOperationError);
    expect(String(error)).not.toContain(providerMessage);
    expect(String(error)).not.toContain("secret@example.com");
  });
});
