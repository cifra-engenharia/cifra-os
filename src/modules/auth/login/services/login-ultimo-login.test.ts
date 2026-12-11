import { describe, expect, it, vi } from "vitest";
import { executarLogin } from "./login.service";
import { RegistrarUltimoLoginService } from "./ultimo-login.service";

const credentials = {
  email: "teste@cifraengenharia.com.br",
  senha: "sintetica",
};
describe("registro no login", () => {
  it("mantém o destino autorizado quando banco e diagnóstico falham", async () => {
    const recorder = new RegistrarUltimoLoginService(
      { registrar: vi.fn().mockRejectedValue(new Error("banco")) },
      vi.fn().mockRejectedValue(new Error("diagnóstico")),
    );
    const result = await executarLogin(credentials, {
      signInWithPassword: vi.fn().mockResolvedValue({ sub: "auth" }),
      resolveAccess: vi
        .fn()
        .mockResolvedValue({ status: "AUTORIZADO", usuarioId: "confiavel" }),
      registrarUltimoLogin: (id) => recorder.execute(id),
    });
    expect(result).toEqual({ status: "REDIRECIONAR", destino: "/portais" });
  });
  it.each(["ADMIN", "REGULAR"])(
    "registra acesso de %s após autorização",
    async (tipoUsuario) => {
      const registrarUltimoLogin = vi.fn();
      const resolveAccess = vi.fn().mockResolvedValue({
        status: "AUTORIZADO",
        usuarioId: "confiavel",
        tipoUsuario,
      });
      const result = await executarLogin(credentials, {
        signInWithPassword: vi.fn().mockResolvedValue({ sub: "auth" }),
        resolveAccess,
        registrarUltimoLogin,
      });
      expect(result).toEqual({ status: "REDIRECIONAR", destino: "/portais" });
      expect(registrarUltimoLogin).toHaveBeenCalledExactlyOnceWith("confiavel");
      expect(resolveAccess.mock.invocationCallOrder[0]).toBeLessThan(
        registrarUltimoLogin.mock.invocationCallOrder[0],
      );
    },
  );
  it.each([
    "BLOQUEADO",
    "NAO_AUTENTICADO",
    "AGUARDANDO_ACESSO",
    "TROCA_SENHA_OBRIGATORIA",
    "CANDIDATURA_ADMIN",
  ])("não registra %s", async (status) => {
    const registrarUltimoLogin = vi.fn();
    await executarLogin(credentials, {
      signInWithPassword: vi.fn().mockResolvedValue({ sub: "auth" }),
      resolveAccess: vi.fn().mockResolvedValue({ status }),
      registrarUltimoLogin,
    });
    expect(registrarUltimoLogin).not.toHaveBeenCalled();
  });
  it("não registra credenciais rejeitadas", async () => {
    const registrarUltimoLogin = vi.fn();
    await executarLogin(credentials, {
      signInWithPassword: vi.fn().mockRejectedValue(new Error()),
      resolveAccess: vi.fn(),
      registrarUltimoLogin,
    });
    expect(registrarUltimoLogin).not.toHaveBeenCalled();
  });
});
