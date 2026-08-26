import { describe, expect, it, vi } from "vitest";
import { ContratoService } from "./contratos.service";
import type { ContratoRepository } from "./contratos.repository";

const validInput = {
  codigo: "ct-001",
  nomeFantasia: "Operação Agreste",
  contrato: "Contrato Administrativo 001/2026",
  clienteId: "11111111-1111-4111-8111-111111111111",
  estadoId: "22222222-2222-4222-8222-222222222222",
  gestorId: "33333333-3333-4333-8333-333333333333",
  diretorId: "44444444-4444-4444-8444-444444444444",
  dtInicioCont: "2026-01-01",
  dtEncExec: "2026-11-30",
  dtEncVigCont: "2026-12-31",
  situacao: "ATIVO",
  valorContratual: "125000.50",
  saldoEstimado: "100000.00",
  percExecutado: "20.00",
  renovavel: "true",
  reajusteDisp: "false",
  adtRecomendado: "",
  tpGarantia: "Seguro garantia",
  valorGarantia: "5000.00",
  vigGarantia: "2026-12-31",
  nvAlerta: "2",
  obs: "Observação",
};

function runtime() {
  const transaction = {
    acquireLocks: vi.fn(),
    findActiveByCode: vi.fn().mockResolvedValue(null),
    validateAssignments: vi.fn().mockResolvedValue(undefined),
    create: vi
      .fn()
      .mockImplementation(async (data) => ({
        ...data,
        id: "contrato-1",
        ativo: true,
        versao: 1,
      })),
    createAudit: vi.fn(),
  };
  const repository = {
    withTransaction: vi.fn(async (operation) => operation(transaction)),
  } as unknown as ContratoRepository;
  const vigencia = {
    getConfiguration: vi.fn(),
    requireValidConfiguration: vi.fn().mockResolvedValue([]),
  };
  return {
    transaction,
    repository,
    vigencia,
    service: new ContratoService(repository, vigencia),
  };
}

describe("criação de Contrato", () => {
  it("valida configuração e grava Contrato e auditoria na mesma transação", async () => {
    const r = runtime();
    const created = await r.service.create(validInput, {
      usuarioId: "usuario-1",
      requestId: "request-1",
    });

    expect(r.vigencia.requireValidConfiguration).toHaveBeenCalledOnce();
    expect(r.transaction.acquireLocks).toHaveBeenCalledWith([
      "contrato:codigo:ct-001",
    ]);
    expect(r.transaction.validateAssignments).toHaveBeenCalledWith(
      expect.objectContaining({ clienteId: validInput.clienteId }),
    );
    expect(r.transaction.create).toHaveBeenCalledWith(
      expect.objectContaining({
        codigo: "ct-001",
        nomeFantasia: "Operação Agreste",
        valorContratual: "125000.50",
      }),
    );
    expect(r.transaction.createAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        contratoId: "contrato-1",
        usuarioId: "usuario-1",
        requestId: "request-1",
      }),
    );
    expect(created.id).toBe("contrato-1");
  });

  it("rejeita nome fantasia vazio e datas fora de ordem antes de persistir", async () => {
    const r = runtime();
    await expect(
      r.service.create(
        { ...validInput, nomeFantasia: "", dtEncExec: "2025-12-31" },
        { usuarioId: "u", requestId: "r" },
      ),
    ).rejects.toThrow();
    expect(r.repository.withTransaction).not.toHaveBeenCalled();
  });

  it("rejeita configuração global ausente antes de abrir a transação", async () => {
    const r = runtime();
    r.vigencia.requireValidConfiguration.mockRejectedValue(
      new Error("Configuração inválida"),
    );
    await expect(
      r.service.create(validInput, { usuarioId: "u", requestId: "r" }),
    ).rejects.toThrow("Configuração inválida");
    expect(r.repository.withTransaction).not.toHaveBeenCalled();
  });

  it("rejeita código já usado por outro Contrato ativo", async () => {
    const r = runtime();
    r.transaction.findActiveByCode.mockResolvedValue("contrato-existente");

    await expect(
      r.service.create(validInput, { usuarioId: "u", requestId: "r" }),
    ).rejects.toThrow("Já existe um Contrato ativo com esse código.");

    expect(r.transaction.validateAssignments).not.toHaveBeenCalled();
    expect(r.transaction.create).not.toHaveBeenCalled();
    expect(r.transaction.createAudit).not.toHaveBeenCalled();
  });
});
