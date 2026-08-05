import { CategoriaCargo, type Cargo } from "@/generated/prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { CargoError } from "./cargos.errors";
import type { CargoRepository, CargoTransaction } from "./cargos.repository";
import { CargoService } from "./cargos.service";

const now = new Date("2026-08-05T12:00:00.000Z");

function cargo(overrides: Partial<Cargo> = {}): Cargo {
  return {
    id: crypto.randomUUID(),
    nome: "Gerente de contratos",
    categoria: CategoriaCargo.GERENCIA,
    ativo: true,
    versao: 1,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function createMocks() {
  const transaction: CargoTransaction = {
    acquireLocks: vi.fn().mockResolvedValue(undefined),
    findById: vi.fn(),
    findByNormalizedName: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    createAudit: vi.fn().mockResolvedValue(undefined),
  };
  const repository: CargoRepository = {
    list: vi.fn(),
    findById: vi.fn(),
    withTransaction: vi.fn(async (operation) => operation(transaction)),
  };
  return { repository, transaction, service: new CargoService(repository) };
}

describe("CargoService", () => {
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
      busca: "  gerente  ",
      status: "ATIVO",
      pagina: "2",
    });

    expect(runtime.repository.list).toHaveBeenCalledWith({
      busca: "gerente",
      status: "ATIVO",
      pagina: 2,
      pageSize: 10,
    });
    expect(result).toMatchObject({ pagina: 2, totalPages: 3, total: 24 });
  });

  it("cria cargo normalizado e auditoria na mesma transação", async () => {
    const created = cargo();
    vi.mocked(runtime.transaction.findByNormalizedName).mockResolvedValue(null);
    vi.mocked(runtime.transaction.create).mockResolvedValue(created);

    await expect(
      runtime.service.create(
        { nome: "  Gerente   de contratos ", categoria: "GERENCIA" },
        { usuarioId: crypto.randomUUID(), requestId: crypto.randomUUID() },
      ),
    ).resolves.toEqual(created);

    expect(runtime.transaction.acquireLocks).toHaveBeenCalledWith([
      "cargo:nome:gerente de contratos",
    ]);
    expect(runtime.transaction.create).toHaveBeenCalledWith({
      nome: "Gerente de contratos",
      categoria: CategoriaCargo.GERENCIA,
    });
    expect(runtime.transaction.createAudit).toHaveBeenCalledOnce();
  });

  it("rejeita nome duplicado sem expor detalhes internos", async () => {
    vi.mocked(runtime.transaction.findByNormalizedName).mockResolvedValue(
      cargo(),
    );

    await expect(
      runtime.service.create(
        { nome: "gerente de contratos", categoria: "GERENCIA" },
        { usuarioId: crypto.randomUUID(), requestId: crypto.randomUUID() },
      ),
    ).rejects.toEqual(new CargoError("CARGO_NOME_DUPLICADO"));
    expect(runtime.transaction.create).not.toHaveBeenCalled();
  });

  it("edita nome e categoria com controle de versão", async () => {
    const current = cargo();
    const updated = cargo({
      ...current,
      nome: "Diretor técnico",
      categoria: CategoriaCargo.DIRETORIA,
      versao: 2,
    });
    vi.mocked(runtime.transaction.findById).mockResolvedValue(current);
    vi.mocked(runtime.transaction.findByNormalizedName).mockResolvedValue(null);
    vi.mocked(runtime.transaction.update).mockResolvedValue(updated);

    await expect(
      runtime.service.update(
        {
          id: current.id,
          nome: updated.nome,
          categoria: updated.categoria,
          versao: current.versao,
        },
        { usuarioId: crypto.randomUUID(), requestId: crypto.randomUUID() },
      ),
    ).resolves.toEqual(updated);
    expect(runtime.transaction.createAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "ATUALIZACAO",
        changedFields: ["nome", "categoria"],
      }),
    );
  });

  it("inativa e reativa sem excluir o cargo", async () => {
    const active = cargo();
    const inactive = cargo({ ...active, ativo: false, versao: 2 });
    vi.mocked(runtime.transaction.findById)
      .mockResolvedValueOnce(active)
      .mockResolvedValueOnce(inactive);
    vi.mocked(runtime.transaction.update)
      .mockResolvedValueOnce(inactive)
      .mockResolvedValueOnce(cargo({ ...inactive, ativo: true, versao: 3 }));
    const context = {
      usuarioId: crypto.randomUUID(),
      requestId: crypto.randomUUID(),
    };

    await runtime.service.inactivate(
      { id: active.id, versao: active.versao },
      context,
    );
    await runtime.service.reactivate(
      { id: active.id, versao: inactive.versao },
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

  it("aceita somente cargo ativo em novos vínculos", async () => {
    vi.mocked(runtime.repository.findById).mockResolvedValue(
      cargo({ ativo: false }),
    );

    await expect(
      runtime.service.requireActiveForAssignment(crypto.randomUUID()),
    ).rejects.toEqual(new CargoError("CARGO_INATIVO"));
  });
});
