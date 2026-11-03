import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { recoverAdminAction } from "./recuperacao-admin.actions";

const mocks = vi.hoisted(() => ({
  authorize: vi.fn(),
  recover: vi.fn(),
  deliver: vi.fn(),
}));
vi.mock("../notificacoes/entregas.runtime", () => ({
  processarEvento: mocks.deliver,
}));
vi.mock("@/modules/auth/authorization/authorization.server", () => ({
  requirePermission: mocks.authorize,
}));
vi.mock("./runtime", () => ({
  createAdminRecoveryRuntime: () => ({ recover: mocks.recover }),
}));
function form() {
  const data = new FormData();
  data.set("requestId", randomUUID());
  data.set("expectedAdminId", randomUUID());
  data.set("confirmed", "on");
  return data;
}
beforeEach(() => {
  vi.resetAllMocks();
  mocks.authorize.mockResolvedValue({
    tipoUsuario: "REGULAR",
    usuarioId: randomUUID(),
  });
  mocks.recover.mockResolvedValue({
    status: "EMITIDA",
    password: "synthetic-secret",
    expiresAt: new Date("2026-11-03T13:00:00Z"),
    internal: "never return",
  });
});
describe("ação de recuperação", () => {
  it("tenta a entrega somente após a recuperação confirmada", async () => {
    const data = form();
    await recoverAdminAction(data);
    expect(mocks.deliver).toHaveBeenCalledWith(data.get("requestId"));
    expect(mocks.deliver.mock.invocationCallOrder[0]).toBeGreaterThan(
      mocks.recover.mock.invocationCallOrder[0],
    );
  });
  it("preserva a senha original se a tentativa de entrega falhar após commit", async () => {
    mocks.deliver.mockRejectedValue(new Error("SMTP indisponível"));
    expect(await recoverAdminAction(form())).toMatchObject({
      status: "EMITIDA",
      password: "synthetic-secret",
    });
    expect(mocks.deliver).toHaveBeenCalled();
  });
  it("retorna somente resultado, senha e validade", async () => {
    expect(await recoverAdminAction(form())).toEqual({
      status: "EMITIDA",
      password: "synthetic-secret",
      expiresAt: "2026-11-03T13:00:00.000Z",
    });
    expect(mocks.authorize).toHaveBeenCalledWith(
      "admin.usuarios.redefinir_senha_admin",
    );
  });
  it.each(["ADMIN", "INVALID_SESSION", "MISSING_PERMISSION"])(
    "recusa %s",
    async (type) => {
      if (type === "ADMIN")
        mocks.authorize.mockResolvedValue({ tipoUsuario: type });
      else mocks.authorize.mockRejectedValue(new Error(type));
      expect(await recoverAdminAction(form())).toMatchObject({
        status: "ERRO",
      });
      expect(mocks.recover).not.toHaveBeenCalled();
    },
  );
  it("recusa solicitação sem confirmação", async () => {
    const data = form();
    data.delete("confirmed");
    expect(await recoverAdminAction(data)).toMatchObject({ status: "ERRO" });
    expect(mocks.recover).not.toHaveBeenCalled();
  });
  it("recusa UUID inválido antes do serviço", async () => {
    const data = form();
    data.set("requestId", "invalid");
    expect(await recoverAdminAction(data)).toMatchObject({ status: "ERRO" });
    expect(mocks.recover).not.toHaveBeenCalled();
  });
  it("replay não retorna segredo anterior", async () => {
    mocks.recover.mockResolvedValue({
      status: "JA_PROCESSADA",
      password: "should-not-return",
    });
    expect(await recoverAdminAction(form())).toEqual({
      status: "JA_PROCESSADA",
    });
  });
  it("sanitiza erros de persistência sem registrar credenciais", async () => {
    mocks.recover.mockRejectedValue(
      new Error("synthetic-secret provider detail"),
    );
    const result = await recoverAdminAction(form());
    expect(result.status).toBe("ERRO");
    expect(JSON.stringify(result)).not.toContain("synthetic-secret");
  });
});
