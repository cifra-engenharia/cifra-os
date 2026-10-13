import { describe, expect, it, vi } from "vitest";
import {
  createContratoSchema,
  updateContratoSchema,
} from "./contratos.schemas";
import { ContratoService } from "./contratos.service";
import type { ContratoRepository } from "./contratos.repository";

const id = "11111111-1111-4111-8111-111111111111";
const garantiaId = "22222222-2222-4222-8222-222222222222";
const context = { usuarioId: "u", requestId: "r" };

function runtime() {
  const previous = {
    ...createContratoSchema.parse({}),
    id,
    ativo: true,
    versao: 1,
    garantias: [
      {
        id: garantiaId,
        posicao: 0,
        tpGarantia: "Seguro",
        valorGarantia: "20",
        vigGarantia: null,
      },
    ],
  };
  const transaction = {
    acquireLocks: vi.fn(),
    findForUpdate: vi.fn().mockResolvedValue(previous),
    validateAssignments: vi.fn(),
    update: vi.fn().mockResolvedValue(previous),
    createUpdateAudit: vi.fn(),
    findActiveByCode: vi.fn(),
  };
  const repository = {
    withTransaction: vi.fn(async (operation) => operation(transaction)),
  } as unknown as ContratoRepository;
  return { transaction, service: new ContratoService(repository) };
}

describe("coleção de garantias", () => {
  it("aceita zero, várias, parciais e valor zero; ignora somente novos grupos vazios", () => {
    expect(createContratoSchema.parse({}).garantias).toEqual([]);
    expect(
      createContratoSchema.parse({
        garantias: [{}, { tpGarantia: " Seguro " }, { valorGarantia: "0" }],
      }).garantias,
    ).toEqual([
      { tpGarantia: "Seguro", valorGarantia: null, vigGarantia: null },
      { tpGarantia: null, valorGarantia: "0", vigGarantia: null },
    ]);
  });
  it("preserva omissão da coleção e do valor; limpar garantia salva mantém ID", () => {
    expect(updateContratoSchema.parse({ id, versao: 1 })).not.toHaveProperty(
      "garantias",
    );
    const result = updateContratoSchema.parse({
      id,
      versao: 1,
      garantias: [{ id: garantiaId }],
    });
    expect(result.garantias).toEqual([
      { id: garantiaId, tpGarantia: null, vigGarantia: null },
    ]);
  });
  it("rejeita IDs inválidos e duplicados e contextualiza erros", () => {
    expect(
      updateContratoSchema.safeParse({
        id,
        versao: 1,
        garantias: [{ id: "inválido" }],
      }).success,
    ).toBe(false);
    expect(
      updateContratoSchema.safeParse({
        id,
        versao: 1,
        garantias: [{ id: garantiaId }, { id: garantiaId }],
      }).success,
    ).toBe(false);
    const result = createContratoSchema.safeParse({
      garantias: [{}, { valorGarantia: "-1" }],
    });
    expect(result.success).toBe(false);
    if (!result.success)
      expect(result.error.issues[0].path).toEqual([
        "garantias",
        1,
        "valorGarantia",
      ]);
  });
  it("rejeita ID de outra garantia antes de gravar", async () => {
    const r = runtime();
    await expect(
      r.service.update({ id, versao: 1, garantias: [{ id }] }, context),
    ).rejects.toThrow("garantia");
    expect(r.transaction.update).not.toHaveBeenCalled();
  });
  it("exige autorização financeira para remover por omissão", async () => {
    const r = runtime();
    await expect(
      r.service.update({ id, versao: 1, garantias: [] }, context),
    ).rejects.toThrow("permissão");
    expect(r.transaction.update).not.toHaveBeenCalled();
  });
  it("autoriza remoção antes da escrita e dentro da transação", async () => {
    const r = runtime();
    const authorizeFinancial = vi.fn().mockResolvedValue(undefined);
    await r.service.update(
      { id, versao: 1, garantias: [] },
      { ...context, authorizeFinancial },
    );
    expect(authorizeFinancial).toHaveBeenCalledOnce();
    expect(authorizeFinancial.mock.invocationCallOrder[0]).toBeLessThan(
      r.transaction.update.mock.invocationCallOrder[0],
    );
  });
  it("permite tipo e vigência sem valor e sem remoção com apenas editar", async () => {
    const r = runtime();
    await r.service.update(
      {
        id,
        versao: 1,
        garantias: [
          { id: garantiaId, tpGarantia: "Novo" },
          { tpGarantia: "Caução" },
        ],
      },
      context,
    );
    expect(r.transaction.update).toHaveBeenCalledOnce();
  });
  it("bloqueia informar valor sem autorização no service", async () => {
    const r = runtime();
    await expect(
      r.service.update(
        { id, versao: 1, garantias: [{ id: garantiaId, valorGarantia: "0" }] },
        context,
      ),
    ).rejects.toThrow("permissão");
    expect(r.transaction.update).not.toHaveBeenCalled();
  });
});
