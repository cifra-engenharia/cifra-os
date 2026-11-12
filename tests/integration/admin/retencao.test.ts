import { randomUUID } from "node:crypto";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { afterAll, describe, expect, it } from "vitest";
import { prismaTest } from "@/core/database/prisma-test";
import { AuditoriaPolicyService } from "@/modules/admin/configuracoes/auditoria-policy.service";
import { PrismaConfiguracaoRepository } from "@/modules/admin/configuracoes/configuracoes.repository";
import { PrismaUsuarioRepository } from "@/modules/admin/usuarios/usuarios.repository";
import { UsuarioService } from "@/modules/admin/usuarios/usuarios.service";
import { presentUsuarioDetail } from "@/modules/admin/usuarios/usuarios.presentation";
import { withAdminTransferFixture } from "../admin-transfer-fixture";

afterAll(() => prismaTest.$disconnect());
describe("retenção na leitura administrativa", () => {
  it("abre efetivamente RepeatableRead no PostgreSQL, sem fixture de savepoint", async () => {
    let isolation: string | undefined;
    const db = new Proxy(prismaTest, {
      get(target, key) {
        if (key === "$transaction")
          return <T>(
            work: (tx: Prisma.TransactionClient) => Promise<T>,
            options: { isolationLevel: Prisma.TransactionIsolationLevel },
          ) =>
            target.$transaction(async (tx) => {
              const rows = await tx.$queryRaw<
                Array<{ level: string }>
              >`SELECT current_setting('transaction_isolation') AS level`;
              isolation = rows[0].level;
              return work(tx);
            }, options);
        return Reflect.get(target, key);
      },
    }) as PrismaClient;
    expect(
      await new PrismaUsuarioRepository(db).findDetail(randomUUID()),
    ).toBeNull();
    expect(isolation).toBe("repeatable read");
  });
  it("reconstrói decisões reais sem mudar conteúdo, contagem ou outros módulos", async () => {
    await withAdminTransferFixture(async (db) => {
      const actor = await db.usuario.create({
        data: {
          authUserId: randomUUID(),
          email: `retencao-${randomUUID()}@example.test`,
          tipoUsuario: "ADMIN",
          status: "INATIVO",
        },
      });
      const policy = new AuditoriaPolicyService(
        new PrismaConfiguracaoRepository(db),
        async () => ({ usuarioId: actor.id }),
      );
      const usuario = new UsuarioService(new PrismaUsuarioRepository(db));
      const requestId = randomUUID();
      for (const modulo of ["ADMIN", "RH"] as const)
        await db.auditoria.create({
          data: {
            modulo,
            entidade: "USUARIO",
            entidadeId: actor.id,
            acao: "ATUALIZACAO",
            requestId,
            createdAt: new Date("2000-01-31T12:00:00Z"),
            dadosNovos: { original: true },
          },
        });
      const originals = await db.auditoria.findMany({
        where: { requestId },
        orderBy: { id: "asc" },
      });
      const count = await db.auditoria.count();
      const current = await policy.read();
      const saved = await policy.update(
        {
          prazo: "PERSONALIZADO",
          meses: 1,
          alcance: "RETROATIVO",
          confirmada: true,
          versaoPrazo: current.versaoPrazo,
          versaoAlcance: current.versaoAlcance,
        },
        randomUUID(),
      );
      const detail = (await usuario.detail(actor.id))!;
      expect(detail.historico).toHaveLength(2);
      expect(detail.historico.find((r) => r.modulo === "ADMIN")).toMatchObject({
        retencao: {
          meses: 1,
          expiraEm: new Date("2000-02-29T12:00:00Z"),
          situacao: "EXPIRADA",
        },
      });
      expect(
        detail.historico.find((r) => r.modulo === "RH"),
      ).not.toHaveProperty("retencao");
      expect(
        presentUsuarioDetail(detail).historico.find(
          (r) => r.modulo === "ADMIN",
        ),
      ).toMatchObject({ retencao: { expiraEm: "2000-02-29T12:00:00.000Z" } });
      await policy.update(
        {
          prazo: "10_ANOS",
          versaoPrazo: saved.versaoPrazo,
          versaoAlcance: saved.versaoAlcance,
        },
        randomUUID(),
      );
      expect(
        (await usuario.detail(actor.id))!.historico.find(
          (r) => r.modulo === "ADMIN",
        ),
      ).toMatchObject({ retencao: { meses: 1 } });
      expect(
        await db.auditoria.findMany({
          where: { requestId },
          orderBy: { id: "asc" },
        }),
      ).toEqual(originals);
      expect(await db.auditoria.count()).toBe(count + 4);
    });
  });
});
