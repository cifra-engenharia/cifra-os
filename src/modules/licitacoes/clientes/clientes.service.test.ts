import type { Cliente } from "@/generated/prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ClienteError } from "./clientes.errors";
import type {
  ClienteRepository,
  ClienteTransaction,
} from "./clientes.repository";
import { ClienteService } from "./clientes.service";

const now = new Date("2026-08-14T12:00:00.000Z");

function cliente(overrides: Partial<Cliente> = {}): Cliente {
  return {
    id: crypto.randomUUID(),
    nome: "Companhia de Saneamento",
    nomeNormalizado: "companhia de saneamento",
    ativo: true,
    versao: 1,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function createMocks() {
  const transaction: ClienteTransaction = {
    acquireLocks: vi.fn().mockResolvedValue(undefined),
    findById: vi.fn(),
    findByNormalizedName: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    createAudit: vi.fn().mockResolvedValue(undefined),
  };
  const repository: ClienteRepository = {
    list: vi.fn(),
    findById: vi.fn(),
    withTransaction: vi.fn(async (operation) => operation(transaction)),
  };
  return {
    repository,
    transaction,
    service: new ClienteService(repository),
  };
}

describe("ClienteService", () => {
  let runtime: ReturnType<typeof createMocks>;

  beforeEach(() => {
    runtime = createMocks();
  });

  it("normaliza filtros e pagina a listagem", async () => {
    vi.mocked(runtime.repository.list).mockResolvedValue({
      items: [],
      total: 24,
    });

    const result = await runtime.service.list({
      busca: "  saneamento  ",
      status: "ATIVO",
      pagina: "2",
    });

    expect(runtime.repository.list).toHaveBeenCalledWith({
      busca: "saneamento",
      status: "ATIVO",
      pagina: 2,
      pageSize: 10,
    });
    expect(result).toMatchObject({ pagina: 2, totalPages: 3, total: 24 });
  });

  it("cria cliente com nome normalizado e auditoria na mesma transação", async () => {
    const created = cliente();
    vi.mocked(runtime.transaction.findByNormalizedName).mockResolvedValue(null);
    vi.mocked(runtime.transaction.create).mockResolvedValue(created);

    await expect(
      runtime.service.create(
        { nome: "  Companhia   de Saneamento  " },
        { usuarioId: crypto.randomUUID(), requestId: crypto.randomUUID() },
      ),
    ).resolves.toEqual(created);

    expect(runtime.transaction.acquireLocks).toHaveBeenCalledWith([
      "cliente:nome:companhia de saneamento",
    ]);
    expect(runtime.transaction.create).toHaveBeenCalledWith({
      nome: "Companhia de Saneamento",
      nomeNormalizado: "companhia de saneamento",
    });
    expect(runtime.transaction.createAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "CRIACAO",
        changedFields: ["nome", "ativo"],
      }),
    );
  });

  it("orienta a reativação quando o nome já pertence a cliente inativo", async () => {
    vi.mocked(runtime.transaction.findByNormalizedName).mockResolvedValue(
      cliente({ ativo: false }),
    );

    await expect(
      runtime.service.create(
        { nome: "companhia de saneamento" },
        { usuarioId: crypto.randomUUID(), requestId: crypto.randomUUID() },
      ),
    ).rejects.toEqual(new ClienteError("CLIENTE_INATIVO_EXISTENTE"));
    expect(runtime.transaction.create).not.toHaveBeenCalled();
  });

  it("edita o nome com controle de versão", async () => {
    const current = cliente();
    const updated = cliente({
      ...current,
      nome: "Companhia Estadual",
      nomeNormalizado: "companhia estadual",
      versao: 2,
    });
    vi.mocked(runtime.transaction.findById).mockResolvedValue(current);
    vi.mocked(runtime.transaction.findByNormalizedName).mockResolvedValue(null);
    vi.mocked(runtime.transaction.update).mockResolvedValue(updated);

    await expect(
      runtime.service.update(
        {
          id: current.id,
          nome: " Companhia   Estadual ",
          versao: current.versao,
        },
        { usuarioId: crypto.randomUUID(), requestId: crypto.randomUUID() },
      ),
    ).resolves.toEqual(updated);
    expect(runtime.transaction.update).toHaveBeenCalledWith({
      id: current.id,
      nome: "Companhia Estadual",
      nomeNormalizado: "companhia estadual",
      versao: 1,
    });
  });

  it("inativa e reativa sem excluir o cliente", async () => {
    const active = cliente();
    const inactive = cliente({ ...active, ativo: false, versao: 2 });
    const reactivated = cliente({ ...inactive, ativo: true, versao: 3 });
    vi.mocked(runtime.transaction.findById)
      .mockResolvedValueOnce(active)
      .mockResolvedValueOnce(inactive);
    vi.mocked(runtime.transaction.update)
      .mockResolvedValueOnce(inactive)
      .mockResolvedValueOnce(reactivated);
    const context = {
      usuarioId: crypto.randomUUID(),
      requestId: crypto.randomUUID(),
    };

    await runtime.service.inactivate(
      { id: active.id, versao: active.versao },
      context,
    );
    await runtime.service.reactivate(
      { id: inactive.id, versao: inactive.versao },
      context,
    );

    expect(runtime.transaction.update).toHaveBeenNthCalledWith(1, {
      id: active.id,
      versao: 1,
      ativo: false,
    });
    expect(runtime.transaction.update).toHaveBeenNthCalledWith(2, {
      id: active.id,
      versao: 2,
      ativo: true,
    });
    expect(runtime.transaction.createAudit).toHaveBeenCalledTimes(2);
  });

  it("rejeita edição concorrente", async () => {
    const current = cliente();
    vi.mocked(runtime.transaction.findById).mockResolvedValue(current);
    vi.mocked(runtime.transaction.findByNormalizedName).mockResolvedValue(null);
    vi.mocked(runtime.transaction.update).mockResolvedValue(null);

    await expect(
      runtime.service.update(
        { id: current.id, nome: "Novo nome", versao: current.versao },
        { usuarioId: crypto.randomUUID(), requestId: crypto.randomUUID() },
      ),
    ).rejects.toEqual(new ClienteError("CLIENTE_CONFLITO_VERSAO"));
  });

  it("não permite editar Cliente inativo pelo fluxo comum", async () => {
    const current = cliente({ ativo: false });
    vi.mocked(runtime.transaction.findById).mockResolvedValue(current);

    await expect(
      runtime.service.update(
        { id: current.id, nome: "Novo nome", versao: current.versao },
        { usuarioId: crypto.randomUUID(), requestId: crypto.randomUUID() },
      ),
    ).rejects.toEqual(new ClienteError("CLIENTE_INATIVO"));
    expect(runtime.transaction.update).not.toHaveBeenCalled();
  });
});
