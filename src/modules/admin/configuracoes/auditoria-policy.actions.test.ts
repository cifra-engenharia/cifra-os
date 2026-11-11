import { afterEach, expect, it, vi } from "vitest";
import { updateAuditoriaPolicyAction } from "./auditoria-policy.actions";
import { ConfiguracaoError } from "./configuracoes.errors";
const { update } = vi.hoisted(() => ({ update: vi.fn() }));
vi.mock("./runtime", () => ({
  createConfiguracaoRuntime: () => ({ auditoria: { update } }),
}));
afterEach(() => vi.restoreAllMocks());
it("encaminha a política ao serviço autorizado com correlação gerada no servidor", async () => {
  const log = vi.spyOn(console, "info").mockImplementation(() => {});
  const policy = {
    meses: 12,
    alcance: "NOVOS_REGISTROS",
    versaoPrazo: 1,
    versaoAlcance: 1,
  };
  update.mockResolvedValue(policy);
  const input = {
    prazo: "1_ANO",
    requestId: "nao-confiavel",
    usuarioId: "nao-confiavel",
  };
  const result = await updateAuditoriaPolicyAction(input);
  expect(result).toMatchObject({ status: "SUCESSO", policy });
  expect(update).toHaveBeenLastCalledWith(
    input,
    expect.stringMatching(/^[0-9a-f-]{36}$/),
  );
  expect(JSON.stringify(log.mock.calls)).not.toContain("nao-confiavel");
});
it.each([
  new ConfiguracaoError("CONFIGURACAO_CONFLITO_VERSAO"),
  new Error("segredo-do-provedor"),
])("retorna falha segura com correlação", async (error) => {
  const log = vi.spyOn(console, "info").mockImplementation(() => {});
  update.mockRejectedValue(error);
  const result = await updateAuditoriaPolicyAction({});
  expect(result).toMatchObject({
    status: "ERRO",
    correlationId: expect.stringMatching(/^[0-9a-f-]{36}$/),
  });
  expect(JSON.stringify({ result, logs: log.mock.calls })).not.toContain(
    "segredo-do-provedor",
  );
});
