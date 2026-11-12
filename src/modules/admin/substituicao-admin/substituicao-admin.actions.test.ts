import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { adminTransferAction } from "./substituicao-admin.actions";

const mocks = vi.hoisted(() => ({
  authorize: vi.fn(),
  start: vi.fn(),
  current: vi.fn(),
  adminAction: vi.fn(),
}));
vi.mock("@/modules/auth/authorization/authorization.server", () => ({
  requireAdmin: mocks.authorize,
}));
vi.mock("@/modules/auth/session/runtime", () => ({
  createSessionRuntime: vi.fn(),
}));
vi.mock("./runtime", () => ({ createAdminTransferRuntime: () => mocks }));

function request() {
  const input = {
    operacaoId: randomUUID(),
    email: "candidato@cifraengenharia.com.br",
    confirmacaoEmail: "candidato@cifraengenharia.com.br",
  };
  const form = new FormData();
  form.set("acao", "INICIAR");
  Object.entries(input).forEach(([key, value]) => form.set(key, value));
  return { input, form };
}
beforeEach(() => {
  vi.resetAllMocks();
  mocks.authorize.mockResolvedValue(undefined);
});
describe("DAN-61: continuidade da solicitação de substituição", () => {
  it("preserva chave e endereços quando início e consulta perdem a resposta", async () => {
    const { input, form } = request();
    mocks.start.mockRejectedValue(new Error("RESPOSTA_PERDIDA"));
    mocks.current.mockRejectedValue(new Error("CONSULTA_INDISPONIVEL"));
    const result = await adminTransferAction({ operation: null }, form);
    expect(result).toMatchObject({
      operation: null,
      novaOperacaoId: input.operacaoId,
      solicitacao: input,
    });
    expect(result).not.toHaveProperty("password");
    const replay = await adminTransferAction(result, form);
    expect(replay).toMatchObject({
      novaOperacaoId: input.operacaoId,
      solicitacao: input,
    });
    expect(mocks.start).toHaveBeenNthCalledWith(1, input);
    expect(mocks.start).toHaveBeenNthCalledWith(2, input);
    expect(mocks.authorize).toHaveBeenCalledTimes(2);
  });
  it("não reapresenta senha anterior nem executa início quando autorização falha", async () => {
    const { form } = request();
    mocks.authorize.mockRejectedValue(new Error("NEGADO"));
    mocks.current.mockRejectedValue(new Error("NEGADO"));
    const result = await adminTransferAction(
      { operation: null, password: "senha-sintetica" },
      form,
    );
    expect(mocks.start).not.toHaveBeenCalled();
    expect(result).not.toHaveProperty("password");
    expect(result).not.toHaveProperty("solicitacao");
  });
});
