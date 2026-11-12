import { describe, expect, it, vi } from "vitest";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { PrismaUsuarioRepository } from "../usuarios/usuarios.repository";
import { UsuarioService } from "../usuarios/usuarios.service";
import { AUDITORIA_CONFIGURACAO_CHAVES as keys } from "../configuracoes/auditoria-policy";

describe("snapshot da retenção", () => {
  it("lê eventos e decisões uma vez na mesma transação RepeatableRead", async () => {
    const events = [1, 2].map((id) => ({
      id: String(id),
      modulo: "ADMIN",
      acao: "CRIACAO",
      createdAt: new Date("2020-01-01Z"),
    }));
    const tx = {
      usuario: { findUnique: vi.fn().mockResolvedValue({ id: "user" }) },
      permissao: { findMany: vi.fn().mockResolvedValue([]) },
      configuracao: { findMany: vi.fn().mockResolvedValue([]) },
      auditoria: {
        findMany: vi
          .fn()
          .mockResolvedValueOnce(events)
          .mockResolvedValueOnce([]),
      },
    };
    const transaction = vi.fn(async (work) => work(tx));
    const db = { $transaction: transaction } as unknown as PrismaClient;
    const result = await new UsuarioService(
      new PrismaUsuarioRepository(db),
    ).detail("user");
    expect(transaction).toHaveBeenCalledWith(expect.any(Function), {
      isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
    });
    expect(tx.configuracao.findMany).toHaveBeenCalledTimes(1);
    expect(tx.configuracao.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { chave: { in: Object.values(keys) } },
      }),
    );
    expect(tx.auditoria.findMany).toHaveBeenCalledTimes(2);
    expect(tx.auditoria.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: {
          modulo: "ADMIN",
          entidade: "CONFIGURACAO",
          entidadeId: { in: [] },
        },
      }),
    );
    expect(result?.historico).toHaveLength(2);
    expect(
      result?.historico.every((e) => e.retencao?.situacao === "INDEFINIDA"),
    ).toBe(true);
    expect(result).not.toHaveProperty("retencaoHistory");
  });
});
