import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { createSupabaseAdminClient } from "@/core/supabase/admin";
import { SupabaseUsuarioEmailAuthGateway } from "./usuario-email.auth.gateway";
vi.mock("@/core/supabase/admin", () => ({
  createSupabaseAdminClient: vi.fn(),
}));
const id = randomUUID(),
  email = "novo@cifraengenharia.com.br";
function setup(admin: unknown) {
  vi.mocked(createSupabaseAdminClient).mockReturnValue({
    auth: { admin },
  } as ReturnType<typeof createSupabaseAdminClient>);
  return new SupabaseUsuarioEmailAuthGateway();
}
describe("gateway administrativo de e-mail", () => {
  it("troca direta confirma e-mail preservando metadata e senha", async () => {
    const updateUserById = vi
      .fn()
      .mockResolvedValue({ data: { user: { id, email } }, error: null });
    await setup({ updateUserById }).update(id, email);
    expect(updateUserById).toHaveBeenCalledWith(id, {
      email,
      email_confirm: true,
    });
    expect(createSupabaseAdminClient).toHaveBeenCalledWith(
      expect.any(Function),
    );
  });
  it("confere identidade e endereço retornados pelo provedor", async () => {
    const getUserById = vi
      .fn()
      .mockResolvedValue({
        data: { user: { id, email: email.toUpperCase() } },
        error: null,
      });
    const gateway = setup({ getUserById });
    expect(await gateway.email(id)).toBe(email);
    getUserById.mockResolvedValue({
      data: { user: { id: randomUUID(), email } },
      error: null,
    });
    await expect(gateway.email(id)).rejects.toMatchObject({
      code: "AUTH_FALHOU",
    });
  });
  it.each(["response", "exception", "duplicate"])(
    "sanitiza erros: %s",
    async (mode) => {
      const error = {
        message: "private provider token",
        code: mode === "duplicate" ? "email_exists" : "unexpected_failure",
      };
      const updateUserById =
        mode === "exception"
          ? vi.fn().mockRejectedValue(error)
          : vi.fn().mockResolvedValue({ data: { user: null }, error });
      const gateway = setup({ updateUserById });
      await expect(gateway.update(id, email)).rejects.toMatchObject({
        code: mode === "duplicate" ? "EMAIL_DUPLICADO" : "AUTH_FALHOU",
      });
      await expect(gateway.update(id, email)).rejects.not.toThrow(
        "private provider token",
      );
    },
  );
});
