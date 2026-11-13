import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  resolve: vi.fn(),
  complete: vi.fn(),
  update: vi.fn(),
  register: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  redirect: () => {
    throw new Error("REDIRECT");
  },
}));
vi.mock("@/core/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: { updateUser: mocks.update },
  }),
}));
vi.mock("@/modules/admin/configuracoes/runtime", () => ({
  createConfiguracaoRuntime: () => ({
    seguranca: { validatePassword: vi.fn() },
  }),
}));
vi.mock("../session/runtime", () => ({
  createSessionRuntime: async () => ({
    resolveAccess: { execute: mocks.resolve },
  }),
}));
vi.mock("./runtime", () => ({
  createTemporaryPasswordRuntime: () => ({
    repository: { clearMandatoryChange: mocks.complete },
  }),
}));
vi.mock("../login/ultimo-login.runtime", () => ({
  registrarUltimoLogin: mocks.register,
}));
import { changeMandatoryPasswordAction } from "./change-password.actions";

function submit() {
  const form = new FormData();
  form.set("password", "sintetica");
  form.set("confirmation", "sintetica");
  return changeMandatoryPasswordAction({ error: null }, form);
}
beforeEach(() => {
  vi.resetAllMocks();
  mocks.resolve.mockResolvedValueOnce({
    status: "TROCA_SENHA_OBRIGATORIA",
    usuarioId: "alvo",
    sessionId: "sessao",
  });
  mocks.update.mockResolvedValue({ error: null });
});
describe("último login após troca obrigatória", () => {
  it("revalida acesso após concluir e registra o usuário autorizado", async () => {
    mocks.resolve.mockResolvedValueOnce({
      status: "AUTORIZADO",
      usuarioId: "alvo",
    });
    await expect(submit()).rejects.toThrow("REDIRECT");
    expect(mocks.resolve).toHaveBeenCalledTimes(2);
    expect(mocks.resolve).toHaveBeenLastCalledWith();
    expect(mocks.complete.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.resolve.mock.invocationCallOrder[1],
    );
    expect(mocks.register).toHaveBeenCalledWith("alvo", expect.any(String));
  });
  it.each(["BLOQUEADO", "AGUARDANDO_ACESSO", "TROCA_SENHA_OBRIGATORIA"])(
    "não registra se a revalidação retorna %s",
    async (status) => {
      mocks.resolve.mockResolvedValueOnce({ status });
      await expect(submit()).rejects.toThrow("REDIRECT");
      expect(mocks.register).not.toHaveBeenCalled();
    },
  );
  it("não registra troca malsucedida", async () => {
    mocks.complete.mockRejectedValue(new Error("interno"));
    expect(await submit()).toEqual({ error: expect.any(String) });
    expect(mocks.resolve).toHaveBeenCalledTimes(1);
    expect(mocks.register).not.toHaveBeenCalled();
  });
  it("falha isolada no registro não transforma troca concluída em erro", async () => {
    mocks.resolve.mockResolvedValueOnce({
      status: "AUTORIZADO",
      usuarioId: "alvo",
    });
    mocks.register.mockRejectedValue(new Error("interno"));
    await expect(submit()).rejects.toThrow("REDIRECT");
  });
});
