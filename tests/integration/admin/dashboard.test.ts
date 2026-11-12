import { randomInt, randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { prismaTest } from "@/core/database/prisma-test";
import { PrismaDashboardRepository } from "@/modules/admin/dashboard/dashboard.repository";
import { DashboardService } from "@/modules/admin/dashboard/dashboard.service";
import { withAdminTransferFixture } from "../admin-transfer-fixture";
import { createFuncionarioPessoaData } from "../funcionario-fixtures";

afterAll(() => prismaTest.$disconnect());
const inicio = new Date("2100-01-01T12:00:00Z"),
  fim = new Date("2100-01-08T12:00:00Z");
const query = {
  usuarios: true,
  pendencias: true,
  auditoria: true,
  inicio,
  fim,
};
describe("dashboard no Docker/test", () => {
  it("conta todos os status, inclui Admin e limita espera aos cinco cadastros mais antigos", async () => {
    await withAdminTransferFixture(async (db) => {
      const repo = new PrismaDashboardRepository(db);
      const before = (await repo.read(query)).usuarios!;
      const ids: string[] = [];
      const oldest = await db.usuario.findFirst({
        orderBy: { createdAt: "asc" },
        select: { createdAt: true },
      });
      const createdAt = new Date(
        (oldest?.createdAt.getTime() ?? Date.now()) - 86400000,
      );
      for (let i = 0; i < 7; i++) {
        const employee = await db.funcionario.create({
          data: {
            ...createFuncionarioPessoaData(),
            cpf: randomInt(10000000000, 99999999999).toString(),
          },
        });
        const user = await db.usuario.create({
          data: {
            authUserId: randomUUID(),
            funcionarioId: employee.id,
            email: `${randomUUID()}@cifraengenharia.com.br`,
            status: "AGUARDANDO_ACESSO",
            createdAt,
          },
        });
        ids.push(user.id);
      }
      await db.usuario.create({
        data: {
          authUserId: randomUUID(),
          email: `${randomUUID()}@cifraengenharia.com.br`,
          tipoUsuario: "ADMIN",
          status: "INATIVO",
        },
      });
      const after = (await repo.read(query)).usuarios!;
      expect(after.total).toBe(before.total + 8);
      expect(after.porStatus).toEqual({
        ...before.porStatus,
        INATIVO: before.porStatus.INATIVO + 1,
        AGUARDANDO_ACESSO: before.porStatus.AGUARDANDO_ACESSO + 7,
      });
      expect(after.aguardando.map((u) => u.id)).toEqual(ids.sort().slice(0, 5));
      expect(Object.keys(after.aguardando[0]).sort()).toEqual([
        "createdAt",
        "email",
        "funcionario",
        "id",
      ]);
    });
  });
  it("pendências de todos os módulos: exclui encerradas e destaca somente críticas abertas/em análise", async () => {
    await withAdminTransferFixture(async (db) => {
      const repo = new PrismaDashboardRepository(db);
      const before = (await repo.read(query)).pendencias!;
      const ids: string[] = [];
      const newest = await db.pendenciaAdministrativa.findFirst({
        orderBy: { createdAt: "desc" },
        select: { createdAt: true },
      });
      const createdAt = new Date(
        Math.max(fim.getTime(), newest?.createdAt.getTime() ?? 0) + 86400000,
      );
      for (let i = 0; i < 10; i++) {
        const record = await db.pendenciaAdministrativa.create({
          data: {
            modulo: i % 2 ? "RH" : "ADMIN",
            tipo: "DAN63",
            origem: "TESTE",
            alvo: randomUUID(),
            descricao: "Pendência sintética",
            status:
              i === 8
                ? "RESOLVIDA"
                : i === 9
                  ? "CANCELADA"
                  : i % 2
                    ? "EM_ANALISE"
                    : "ABERTA",
            prioridade: i === 7 ? "ALTA" : "CRITICA",
            createdAt,
            primeiraOcorrenciaEm: createdAt,
            ultimaOcorrenciaEm: createdAt,
          },
        });
        if (i < 7) ids.push(record.id);
      }
      const after = (await repo.read(query)).pendencias!;
      expect(after.abertas).toBe(before.abertas + 4);
      expect(after.emAnalise).toBe(before.emAnalise + 4);
      expect(after.criticas).toBe(before.criticas + 7);
      expect(after.recentes.map((p) => p.id)).toEqual(
        ids.sort().reverse().slice(0, 5),
      );
    });
  });
  it("janela inclusiva/exclusiva, ADMIN, ALTA, limite e sanitização", async () => {
    await withAdminTransferFixture(async (db) => {
      const repo = new PrismaDashboardRepository(db);
      const before = (await repo.read(query)).auditoria!;
      const ids: string[] = [];
      for (let i = 0; i < 12; i++) {
        const createdAt =
          i === 0
            ? inicio
            : i === 9
              ? new Date(inicio.getTime() - 1)
              : i === 10
                ? fim
                : new Date(fim.getTime() - 1);
        const record = await db.auditoria.create({
          data: {
            modulo: i === 11 ? "RH" : "ADMIN",
            entidade: "USUARIO",
            entidadeId: randomUUID(),
            acao: "CRIACAO",
            resumo: "senha=SINTETICA_NAO_RETORNAR",
            criticidade: i === 8 ? "NORMAL" : "ALTA",
            createdAt,
            dadosNovos: { token: "SINTETICO_NAO_RETORNAR" },
          },
        });
        if (i > 0 && i < 8) ids.push(record.id);
      }
      const after = (await repo.read(query)).auditoria!;
      expect(after.total).toBe(before.total + 9);
      expect(after.alta).toBe(before.alta + 8);
      expect(after.eventos.map((e) => e.id)).toEqual(
        ids.sort().reverse().slice(0, 5),
      );
      const service = new DashboardService(
        repo,
        async () => ({ permissions: new Set(["*"]) }),
        () => fim,
      );
      const result = await service.read();
      expect(JSON.stringify(result.auditoria)).not.toContain("NAO_RETORNAR");
      expect(
        result.auditoria?.eventos.every(
          (e) => e.resumo === "Usuário: criação.",
        ),
      ).toBe(true);
    });
  });
  it("consulta real sem fontes não devolve dados e período vazio devolve zeros", async () => {
    const repo = new PrismaDashboardRepository(prismaTest);
    expect(
      await repo.read({
        ...query,
        usuarios: false,
        pendencias: false,
        auditoria: false,
      }),
    ).toEqual({});
    expect(
      await repo.read({
        ...query,
        usuarios: false,
        pendencias: false,
        inicio: fim,
        fim,
      }),
    ).toEqual({ auditoria: { total: 0, alta: 0, eventos: [] } });
  });
});
