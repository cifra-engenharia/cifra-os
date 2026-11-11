import { describe, expect, it, vi } from "vitest";
import { AuditoriaPolicyService } from "./auditoria-policy.service";
import { CONFIGURACOES_CATALOGO } from "./configuracoes.catalog";
import { ConfiguracaoService } from "./configuracoes.service";
import type {
  ConfiguracaoRepository,
  ConfiguracaoTransaction,
} from "./configuracoes.repository";

const prazo = "admin.auditoria.retencao.meses";
const alcance = "admin.auditoria.retencao.alcance";
const input = {
  prazo: "1_ANO",
  alcance: "NOVOS_REGISTROS",
  versaoPrazo: null,
  versaoAlcance: null,
};
function setup() {
  const tx: ConfiguracaoTransaction = {
    acquireLock: vi.fn(),
    findByKey: vi.fn().mockResolvedValue(null),
    create: vi.fn(async ({ chave, valor }) => ({
      id: chave,
      chave,
      valor,
      versao: 1,
    })),
    update: vi.fn(),
    createAudit: vi.fn(),
  };
  const repository: ConfiguracaoRepository = {
    findManyByKeys: vi.fn().mockResolvedValue([]),
    withTransaction: vi.fn((work) => work(tx)),
  };
  const authorize = vi
    .fn()
    .mockResolvedValue({ usuarioId: "executor-servidor" });
  return {
    tx,
    repository,
    authorize,
    service: new AuditoriaPolicyService(repository, authorize),
  };
}
describe("política de auditoria", () => {
  it("retorna padrão indefinido e novos registros em uma leitura", async () => {
    const { service, repository } = setup();
    await expect(service.read()).resolves.toEqual({
      meses: 0,
      alcance: "NOVOS_REGISTROS",
      versaoPrazo: null,
      versaoAlcance: null,
    });
    expect(repository.findManyByKeys).toHaveBeenCalledTimes(1);
  });
  it.each([
    ["INDEFINIDO", 0],
    ["1_ANO", 12],
    ["2_ANOS", 24],
    ["5_ANOS", 60],
    ["10_ANOS", 120],
    ["PERSONALIZADO", 1],
    ["PERSONALIZADO", 120],
  ])(
    "salva %s (%s meses) e o par de auditorias correlacionadas",
    async (option, meses) => {
      const { service, tx, authorize } = setup();
      await service.update({ ...input, prazo: option, meses }, "correlacao");
      expect(authorize.mock.calls.map(([permission]) => permission)).toEqual([
        "admin.configuracoes.visualizar",
        "admin.configuracoes.editar",
      ]);
      expect(tx.create).toHaveBeenCalledWith({ chave: prazo, valor: meses });
      expect(tx.create).toHaveBeenCalledWith({
        chave: alcance,
        valor: "NOVOS_REGISTROS",
      });
      expect(tx.createAudit).toHaveBeenCalledTimes(2);
      expect(tx.createAudit).toHaveBeenCalledWith(
        expect.objectContaining({
          usuarioId: "executor-servidor",
          requestId: "correlacao",
          previous: { valor: 0 },
          next: { valor: meses },
        }),
      );
      expect(vi.mocked(tx.acquireLock).mock.calls.map(([key]) => key)).toEqual([
        alcance,
        prazo,
      ]);
    },
  );
  it.each([0, -1, 121, 1.5, "12", null, undefined, NaN, Infinity])(
    "rejeita meses personalizados inválidos: %s",
    async (meses) => {
      const { service, repository } = setup();
      await expect(
        service.update({ ...input, prazo: "PERSONALIZADO", meses }, "r"),
      ).rejects.toMatchObject({ code: "CONFIGURACAO_VALOR_INVALIDO" });
      expect(repository.withTransaction).not.toHaveBeenCalled();
    },
  );
  it.each([
    {},
    { prazo: "INVALIDO" },
    { alcance: "TODOS" },
    { versaoPrazo: 0 },
    { versaoAlcance: 1.5 },
  ])("rejeita contrato inválido %j", async (invalid) => {
    const { service } = setup();
    await expect(
      service.update(
        Object.keys(invalid).length ? { ...input, ...invalid } : invalid,
        "r",
      ),
    ).rejects.toMatchObject({ code: "CONFIGURACAO_VALOR_INVALIDO" });
  });
  it.each([false, undefined, "true", 1])(
    "rejeita retroatividade sem confirmação booleana: %s",
    async (confirmada) => {
      const { service, tx } = setup();
      await expect(
        service.update({ ...input, alcance: "RETROATIVO", confirmada }, "r"),
      ).rejects.toMatchObject({ code: "CONFIGURACAO_CONFIRMACAO_OBRIGATORIA" });
      expect(tx.create).not.toHaveBeenCalled();
    },
  );
  it("aceita retroatividade confirmada", async () => {
    const { service, tx } = setup();
    await service.update(
      { ...input, alcance: "RETROATIVO", confirmada: true },
      "r",
    );
    expect(tx.create).toHaveBeenCalledWith({
      chave: alcance,
      valor: "RETROATIVO",
    });
  });
  it.each([1, 2])(
    "recusa autorização %s antes da persistência",
    async (call) => {
      const { service, authorize, repository } = setup();
      if (call === 2)
        authorize.mockResolvedValueOnce({ usuarioId: "executor-servidor" });
      authorize.mockRejectedValueOnce(new Error("negado"));
      await expect(service.update(input, "r")).rejects.toThrow("negado");
      expect(repository.withTransaction).not.toHaveBeenCalled();
    },
  );
  it.each([prazo, alcance])("impede edição isolada: %s", async (chave) => {
    const { repository } = setup();
    const generic = new ConfiguracaoService(CONFIGURACOES_CATALOGO, repository);
    await expect(
      generic.update(
        { chave, valor: chave === prazo ? 12 : "RETROATIVO", versao: null },
        { usuarioId: "u", requestId: "r" },
      ),
    ).rejects.toMatchObject({ code: "CONFIGURACAO_EDICAO_CONJUNTA" });
    expect(repository.withTransaction).not.toHaveBeenCalled();
  });
  it.each([prazo, alcance])(
    "rejeita versão desatualizada de %s antes de escrever",
    async (chave) => {
      const { service, tx } = setup();
      vi.mocked(tx.findByKey).mockImplementation(async (key) =>
        key === chave
          ? {
              id: key,
              chave: key,
              valor: key === prazo ? 12 : "NOVOS_REGISTROS",
              versao: 2,
            }
          : null,
      );
      await expect(service.update(input, "r")).rejects.toMatchObject({
        code: "CONFIGURACAO_CONFLITO_VERSAO",
      });
      expect(tx.create).not.toHaveBeenCalled();
    },
  );
  it("propaga falha da auditoria para rollback transacional", async () => {
    const { service, tx } = setup();
    vi.mocked(tx.createAudit).mockRejectedValue(new Error("falha auditoria"));
    await expect(service.update(input, "r")).rejects.toThrow("falha auditoria");
  });
  it("rejeita política persistida inválida sem fallback", async () => {
    const { service, repository } = setup();
    vi.mocked(repository.findManyByKeys).mockResolvedValue([
      { id: "p", chave: prazo, valor: 121, versao: 1 },
    ]);
    await expect(service.read()).rejects.toMatchObject({
      code: "CONFIGURACAO_VALOR_INVALIDO",
    });
  });
});
