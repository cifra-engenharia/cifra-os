import { describe, expect, it, vi } from "vitest";

import { PrismaVigenciaRepository } from "./vigencia.repository";

describe("PrismaVigenciaRepository", () => {
  it("carrega faixas ativas e inativas na ordem operacional", async () => {
    const prisma = {
      faixaVigencia: {
        findMany: vi.fn().mockResolvedValue([]),
      },
    };
    const repository = new PrismaVigenciaRepository(prisma as never);

    await repository.list();

    expect(prisma.faixaVigencia.findMany).toHaveBeenCalledWith({
      select: {
        id: true,
        ordem: true,
        diasMin: true,
        diasMax: true,
        statusVigencia: true,
        semaforo: true,
        ativo: true,
        versao: true,
      },
      orderBy: [{ ativo: "desc" }, { ordem: "asc" }, { id: "asc" }],
    });
  });
});
