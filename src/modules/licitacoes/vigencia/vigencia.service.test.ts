import { beforeEach, describe, expect, it, vi } from "vitest";

import { VigenciaError } from "./vigencia.errors";
import type {
  FaixaVigenciaRecord,
  VigenciaRepository,
  VigenciaTransaction,
} from "./vigencia.repository";
import { VigenciaService } from "./vigencia.service";

const current: FaixaVigenciaRecord = {
  id: "11111111-1111-4111-8111-111111111111",
  ordem: 1,
  diasMin: 0,
  diasMax: 30,
  statusVigencia: "A_VENCER",
  semaforo: "AMARELO",
  ativo: true,
  versao: 1,
};

function createRuntime() {
  const transaction: VigenciaTransaction = {
    acquireConfigurationLock: vi.fn(),
    list: vi.fn().mockResolvedValue([current]),
    findById: vi.fn().mockResolvedValue(current),
    create: vi.fn(),
    update: vi.fn(),
    reorder: vi.fn(),
    createAudit: vi.fn(),
  };
  const repository: VigenciaRepository = {
    list: vi.fn().mockResolvedValue([current]),
    withTransaction: vi.fn((operation) => operation(transaction)),
  };
  return {
    transaction,
    repository,
    service: new VigenciaService(repository),
  };
}

const context = { usuarioId: "usuario-1", requestId: "request-1" };

describe("VigenciaService", () => {
  beforeEach(() => vi.clearAllMocks());

  it("retorna as faixas e o estado calculado da configuração", async () => {
    const runtime = createRuntime();
    const complete = { ...current, diasMax: null };
    vi.mocked(runtime.repository.list).mockResolvedValue([complete]);

    await expect(runtime.service.getConfiguration()).resolves.toEqual({
      faixas: [complete],
      configuracao: { status: "VALIDA", problemas: [] },
    });
  });

  it("bloqueia o consumidor quando a configuração está vazia ou inválida", async () => {
    const runtime = createRuntime();
    vi.mocked(runtime.repository.list).mockResolvedValueOnce([]);
    await expect(runtime.service.requireValidConfiguration()).rejects.toEqual(
      new VigenciaError("VIGENCIA_CONFIGURACAO_VAZIA"),
    );

    vi.mocked(runtime.repository.list).mockResolvedValueOnce([
      current,
      {
        ...current,
        id: "22222222-2222-4222-8222-222222222222",
        ordem: 2,
        diasMin: 20,
        diasMax: 40,
      },
    ]);
    await expect(runtime.service.requireValidConfiguration()).rejects.toEqual(
      new VigenciaError("VIGENCIA_CONFIGURACAO_INVALIDA"),
    );
  });

  it("cria no final da ordem e audita dentro da mesma transação", async () => {
    const runtime = createRuntime();
    const created = {
      ...current,
      id: "22222222-2222-4222-8222-222222222222",
      ordem: 2,
      diasMin: 31,
      diasMax: null,
      statusVigencia: "REGULAR" as const,
      semaforo: "VERDE" as const,
    };
    vi.mocked(runtime.transaction.create).mockResolvedValue(created);

    await expect(
      runtime.service.create(
        {
          diasMin: 31,
          diasMax: "",
          statusVigencia: "REGULAR",
          semaforo: "VERDE",
        },
        context,
      ),
    ).resolves.toEqual(created);

    expect(runtime.transaction.acquireConfigurationLock).toHaveBeenCalledOnce();
    expect(runtime.transaction.create).toHaveBeenCalledWith({
      ordem: 2,
      diasMin: 31,
      diasMax: null,
      statusVigencia: "REGULAR",
      semaforo: "VERDE",
    });
    expect(runtime.transaction.createAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        faixaId: created.id,
        action: "CRIACAO",
        changedFields: [
          "ordem",
          "diasMin",
          "diasMax",
          "statusVigencia",
          "semaforo",
          "ativo",
        ],
      }),
    );
  });

  it("rejeita sobreposição explicando quais intervalos precisam ser corrigidos", async () => {
    const runtime = createRuntime();

    await expect(
      runtime.service.create(
        {
          diasMin: 20,
          diasMax: 40,
          statusVigencia: "A_VENCER",
          semaforo: "LARANJA",
        },
        context,
      ),
    ).rejects.toThrow("As faixas de 0–30 e 20–40 dias estão sobrepostas.");
    expect(runtime.transaction.create).not.toHaveBeenCalled();
  });

  it("edita com controle otimista e audita somente os campos alterados", async () => {
    const runtime = createRuntime();
    const updated = {
      ...current,
      diasMax: 20,
      semaforo: "LARANJA" as const,
      versao: 2,
    };
    vi.mocked(runtime.transaction.update).mockResolvedValue(updated);

    await runtime.service.update(
      {
        id: current.id,
        versao: 1,
        diasMin: 0,
        diasMax: 20,
        statusVigencia: "A_VENCER",
        semaforo: "LARANJA",
      },
      context,
    );

    expect(runtime.transaction.update).toHaveBeenCalledWith({
      id: current.id,
      versao: 1,
      diasMin: 0,
      diasMax: 20,
      statusVigencia: "A_VENCER",
      semaforo: "LARANJA",
    });
    expect(runtime.transaction.createAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "ATUALIZACAO",
        changedFields: ["diasMax", "semaforo"],
      }),
    );
  });

  it("não sobrescreve uma versão concorrente", async () => {
    const runtime = createRuntime();
    vi.mocked(runtime.transaction.update).mockResolvedValue(null);

    await expect(
      runtime.service.update(
        {
          id: current.id,
          versao: 1,
          diasMin: 0,
          diasMax: 20,
          statusVigencia: "A_VENCER",
          semaforo: "AMARELO",
        },
        context,
      ),
    ).rejects.toEqual(new VigenciaError("VIGENCIA_CONFLITO_VERSAO"));
    expect(runtime.transaction.createAudit).not.toHaveBeenCalled();
  });

  it("inativa a faixa e registra a mudança de estado", async () => {
    const runtime = createRuntime();
    const inactive = { ...current, ativo: false, versao: 2 };
    vi.mocked(runtime.transaction.update).mockResolvedValue(inactive);

    await runtime.service.inactivate(
      { id: current.id, versao: current.versao },
      context,
    );

    expect(runtime.transaction.update).toHaveBeenCalledWith({
      id: current.id,
      versao: 1,
      ativo: false,
    });
    expect(runtime.transaction.createAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "INATIVACAO",
        changedFields: ["ativo"],
      }),
    );
  });

  it("reordena o conjunto ativo e audita cada faixa alterada", async () => {
    const runtime = createRuntime();
    const second = {
      ...current,
      id: "22222222-2222-4222-8222-222222222222",
      ordem: 2,
    };
    const reordered = [
      { ...second, ordem: 1, versao: 2 },
      { ...current, ordem: 2, versao: 2 },
    ];
    vi.mocked(runtime.transaction.list).mockResolvedValue([current, second]);
    vi.mocked(runtime.transaction.reorder).mockResolvedValue(reordered);

    await runtime.service.reorder(
      {
        faixas: [
          { id: second.id, versao: 1 },
          { id: current.id, versao: 1 },
        ],
      },
      context,
    );

    expect(runtime.transaction.reorder).toHaveBeenCalledWith([
      { id: second.id, versao: 1, ordem: 1 },
      { id: current.id, versao: 1, ordem: 2 },
    ]);
    expect(runtime.transaction.createAudit).toHaveBeenCalledTimes(2);
  });
});
