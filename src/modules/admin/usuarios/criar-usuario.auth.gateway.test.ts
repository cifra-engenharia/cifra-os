import { describe, expect, it, vi } from "vitest";

import { SupabaseCriarUsuarioAuthGateway } from "./criar-usuario.auth.gateway";

describe("SupabaseCriarUsuarioAuthGateway", () => {
  it("cria identidade confirmada com senha interna e vínculo em app_metadata", async () => {
    const createUser = vi
      .fn()
      .mockResolvedValue({ data: { user: { id: "auth-id" } }, error: null });
    const deleteUser = vi.fn().mockResolvedValue({ error: null });
    const gateway = new SupabaseCriarUsuarioAuthGateway(
      () => ({ auth: { admin: { createUser, deleteUser } } }) as never,
    );
    await expect(
      gateway.create({
        email: "pessoa@cifraengenharia.com.br",
        funcionarioId: "funcionario-id",
        internalPassword: "internal-only",
      }),
    ).resolves.toBe("auth-id");
    expect(createUser).toHaveBeenCalledWith({
      email: "pessoa@cifraengenharia.com.br",
      password: "internal-only",
      email_confirm: true,
      app_metadata: { funcionario_id: "funcionario-id" },
    });
    await gateway.remove("auth-id");
    expect(deleteUser).toHaveBeenCalledWith("auth-id", false);
  });

  it("não repassa erros brutos do provider", async () => {
    const createUser = vi
      .fn()
      .mockResolvedValue({
        data: { user: null },
        error: new Error("provider secret"),
      });
    const gateway = new SupabaseCriarUsuarioAuthGateway(
      () => ({ auth: { admin: { createUser } } }) as never,
    );
    await expect(
      gateway.create({
        email: "pessoa@cifraengenharia.com.br",
        funcionarioId: "id",
        internalPassword: "internal-only",
      }),
    ).rejects.toThrow("AUTH_CREATE_FAILED");
  });
});
