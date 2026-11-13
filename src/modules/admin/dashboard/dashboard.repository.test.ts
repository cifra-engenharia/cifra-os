import { describe, expect, it, vi } from "vitest";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { PrismaDashboardRepository } from "./dashboard.repository";

describe("consulta restrita do dashboard", () => {
  it("não executa consultas para fontes desautorizadas e mantém uma transação consistente", async () => {
    const tx = {
      usuario: { groupBy: vi.fn(), findMany: vi.fn() },
      pendenciaAdministrativa: { groupBy: vi.fn(), findMany: vi.fn() },
      auditoria: {
        groupBy: vi.fn().mockResolvedValue([]),
        findMany: vi.fn().mockResolvedValue([]),
      },
    };
    const transaction = vi.fn(async (fn: (t: typeof tx) => unknown) => fn(tx));
    const repo = new PrismaDashboardRepository({
      $transaction: transaction,
    } as unknown as PrismaClient);
    const inicio = new Date("2026-11-05T15:00:00Z"),
      fim = new Date("2026-11-12T15:00:00Z");
    const result = await repo.read({
      usuarios: false,
      pendencias: false,
      auditoria: true,
      inicio,
      fim,
    });
    expect(result).toEqual({ auditoria: { total: 0, alta: 0, eventos: [] } });
    expect(transaction).toHaveBeenCalledTimes(1);
    expect(transaction).toHaveBeenCalledWith(expect.any(Function), {
      isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
    });
    expect(tx.usuario.groupBy).not.toHaveBeenCalled();
    expect(tx.usuario.findMany).not.toHaveBeenCalled();
    expect(tx.pendenciaAdministrativa.groupBy).not.toHaveBeenCalled();
    expect(tx.pendenciaAdministrativa.findMany).not.toHaveBeenCalled();
    expect(tx.auditoria.findMany).toHaveBeenCalledWith({
      where: {
        modulo: "ADMIN",
        createdAt: { gte: inicio, lt: fim },
        criticidade: "ALTA",
      },
      select: {
        id: true,
        entidade: true,
        acao: true,
        resumo: true,
        createdAt: true,
      },
      take: 5,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
  });
});
