import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { prismaTest } from "@/core/database/prisma-test";
import { PrismaAuditQueryRepository } from "@/modules/admin/auditoria/consulta.repository";
import { AuditQueryService } from "@/modules/admin/auditoria/consulta.service";
const ids: string[] = [];
afterAll(async () => {
  await prismaTest.auditoria.deleteMany({ where: { id: { in: ids } } });
  await prismaTest.$disconnect();
});
describe("consulta ADMIN no Docker/test", () => {
  it("isola módulos, combina filtros, pagina e mantém dados originais", async () => {
    const action = `DAN43_${randomUUID()}`;
    for (let i = 0; i < 22; i++) {
      const id = randomUUID();
      ids.push(id);
      await prismaTest.auditoria.create({
        data: {
          id,
          modulo: i === 21 ? "RH" : "ADMIN",
          entidade: "USUARIO",
          entidadeId: randomUUID(),
          acao: action,
          criticidade: "ALTA",
          createdAt: new Date("2026-11-12T03:00:00Z"),
          dadosNovos: { status: "ATIVO", senha: "SINTETICO_NAO_RETORNAR" },
        },
      });
    }
    const service = new AuditQueryService(
      new PrismaAuditQueryRepository(prismaTest),
      async () => ({ usuarioId: randomUUID() }),
    );
    const filters = {
      acao: action,
      entidade: "USUARIO",
      criticidade: "ALTA",
      usuarioId: "SEM_EXECUTOR",
      inicio: "2026-11-12",
      fim: "2026-11-12",
    };
    const first = await service.list(filters),
      second = await service.list({ ...filters, pagina: 2 });
    expect(first.total).toBe(21);
    expect(first.items).toHaveLength(20);
    expect(second.items).toHaveLength(1);
    expect(
      new Set([...first.items, ...second.items].map((e) => e.id)).size,
    ).toBe(21);
    const overflow = await service.list({ ...filters, pagina: 1000000 });
    expect(overflow.pagina).toBe(2);
    expect(overflow.items).toHaveLength(1);
    expect(await service.detail(ids[21])).toBeNull();
    const detail = await service.detail(ids[0]);
    expect(detail?.dadosNovos).toEqual({ status: "ATIVO" });
    const csv = await service.export(filters);
    expect(csv).not.toContain("SINTETICO_NAO_RETORNAR");
    expect(csv).not.toContain(ids[21]);
    expect(
      await prismaTest.auditoria.count({ where: { id: { in: ids } } }),
    ).toBe(22);
    expect(
      (await prismaTest.auditoria.findUniqueOrThrow({ where: { id: ids[0] } }))
        .dadosNovos,
    ).toHaveProperty("senha", "SINTETICO_NAO_RETORNAR");
    expect(
      (
        await service.list({
          ...filters,
          inicio: "2026-11-13",
          fim: "2026-11-13",
        })
      ).total,
    ).toBe(0);
  });
});
