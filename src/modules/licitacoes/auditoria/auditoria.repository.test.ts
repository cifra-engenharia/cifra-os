import { beforeEach, describe, expect, it, vi } from "vitest";

import { PrismaAuditoriaRepository } from "./auditoria.repository";

function runtime() {
  const auditoria = {
    findMany: vi.fn(),
    count: vi.fn().mockResolvedValue(1),
  };
  const contrato = { findMany: vi.fn().mockResolvedValue([]) };
  return {
    auditoria,
    contrato,
    repository: new PrismaAuditoriaRepository({ auditoria, contrato } as never),
  };
}

describe("PrismaAuditoriaRepository", () => {
  let r: ReturnType<typeof runtime>;

  beforeEach(() => {
    r = runtime();
    r.auditoria.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        { entidade: "CLIENTE" },
        { entidade: "CONTRATO" },
      ])
      .mockResolvedValueOnce([{ acao: "ATUALIZACAO" }, { acao: "CRIACAO" }])
      .mockResolvedValueOnce([]);
  });

  it("limita toda consulta ao módulo e aplica somente filtros persistidos", async () => {
    const usuarioId = crypto.randomUUID();
    await r.repository.list({
      inicio: "2026-08-01T00:00:00.000Z",
      fim: "2026-08-31T23:59:59.000Z",
      usuarioId,
      entidade: "CLIENTE",
      acao: "ATUALIZACAO",
      contratoId: null,
      pagina: 2,
      pageSize: 20,
    });

    expect(r.auditoria.findMany).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        where: {
          modulo: "LICITACOES",
          usuarioId,
          entidade: "CLIENTE",
          acao: "ATUALIZACAO",
          createdAt: {
            gte: new Date("2026-08-01T00:00:00.000Z"),
            lte: new Date("2026-08-31T23:59:59.000Z"),
          },
        },
        skip: 20,
        take: 20,
      }),
    );
    expect(r.auditoria.count).toHaveBeenCalledWith({
      where: expect.objectContaining({ modulo: "LICITACOES" }),
    });
  });

  it("transforma o filtro de Contrato em entidade e entidadeId", async () => {
    const contratoId = crypto.randomUUID();
    await r.repository.list({
      inicio: null,
      fim: null,
      usuarioId: null,
      entidade: "CONTRATO",
      acao: null,
      contratoId,
      pagina: 1,
      pageSize: 20,
    });

    expect(r.auditoria.findMany).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        where: {
          modulo: "LICITACOES",
          entidade: "CONTRATO",
          entidadeId: contratoId,
        },
      }),
    );
  });
});
