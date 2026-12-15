import { it, expect, vi } from "vitest";
import { SenhaService } from "./senha.service";
import { randomUUID } from "node:crypto";
const ctx = {
  tipoUsuario: "REGULAR" as const,
  usuarioId: randomUUID(),
  incorporado: false,
};
const input = {
  operacaoId: randomUUID(),
  senhaAtual: "antes",
  senhaNova: "depois",
};
function setup() {
  const repo = {
    usuario: vi
      .fn()
      .mockResolvedValue({
        authUserId: randomUUID(),
        email: "example@test.invalid",
      }),
    consultar: vi.fn().mockResolvedValue(null),
    reservar: vi.fn().mockResolvedValue(true),
    finalizar: vi.fn().mockRejectedValue(new Error()),
  };
  const auth = {
    verifyCurrentPassword: vi.fn().mockResolvedValue(true),
    updatePassword: vi.fn().mockResolvedValue("CONCLUIDA"),
  };
  const policy = { validatePassword: vi.fn() };
  return { repo, auth, policy, service: new SenhaService(repo, auth, policy) };
}
it("falha de auditoria final não repete efeito externo", async () => {
  const { service, auth, repo } = setup();
  expect(await service.executar(ctx, input)).toBe("REGISTRO_PENDENTE");
  expect(repo.finalizar).toHaveBeenCalledTimes(2);
  expect(auth.updatePassword).toHaveBeenCalledOnce();
});
it("impede envio sem autorização, senha válida, política ou reserva", async () => {
  const { service, auth, repo, policy } = setup();
  await expect(
    service.executar({ ...ctx, incorporado: true }, input),
  ).rejects.toMatchObject({ code: "SENHA_BLOQUEADA_INCORPORACAO" });
  await expect(
    service.executar({ ...ctx, tipoUsuario: "ADMIN" }, input),
  ).rejects.toThrow();
  auth.verifyCurrentPassword.mockResolvedValueOnce(false);
  await expect(service.executar(ctx, input)).rejects.toMatchObject({
    code: "SENHA_ATUAL_INVALIDA",
  });
  policy.validatePassword.mockRejectedValueOnce(new Error());
  await expect(service.executar(ctx, input)).rejects.toMatchObject({
    code: "SENHA_NOVA_INVALIDA",
  });
  repo.reservar.mockRejectedValueOnce(new Error());
  await expect(service.executar(ctx, input)).rejects.toThrow();
  expect(auth.updatePassword).not.toHaveBeenCalled();
});
