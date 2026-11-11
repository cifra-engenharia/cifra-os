import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { afterAll, describe, expect, it } from "vitest";
import { prismaTest } from "@/core/database/prisma-test";
import { localDatabaseUrl } from "@/core/database/environment";
import { AuditoriaPolicyService } from "@/modules/admin/configuracoes/auditoria-policy.service";
import {
  PrismaConfiguracaoRepository,
  type ConfiguracaoRepository,
} from "@/modules/admin/configuracoes/configuracoes.repository";
import { AUDITORIA_CONFIGURACAO_CHAVES as keys } from "@/modules/admin/configuracoes/auditoria-policy";
import { withAdminTransferFixture } from "../admin-transfer-fixture";

afterAll(() => prismaTest.$disconnect());
describe("política de retenção: transação real", () => {
  it("persiste par, audita antes/depois e preserva histórico; rejeita versão antiga", async () => {
    await withAdminTransferFixture(async (db) => {
      const actor = await db.usuario.create({
        data: {
          authUserId: randomUUID(),
          email: `retencao-${randomUUID()}@example.test`,
          tipoUsuario: "ADMIN",
          status: "INATIVO",
        },
      });
      const repository = new PrismaConfiguracaoRepository(db);
      const service = new AuditoriaPolicyService(repository, async () => ({
        usuarioId: actor.id,
      }));
      const before = await service.read();
      const historical = await db.auditoria.findMany({
        orderBy: { id: "asc" },
      });
      const requestId = randomUUID();
      const saved = await service.update(
        {
          prazo: "PERSONALIZADO",
          meses: 7,
          alcance: "RETROATIVO",
          confirmada: true,
          versaoPrazo: before.versaoPrazo,
          versaoAlcance: before.versaoAlcance,
        },
        requestId,
      );
      expect(await service.read()).toEqual(saved);
      expect(saved).toMatchObject({ meses: 7, alcance: "RETROATIVO" });
      const audits = await db.auditoria.findMany({
        where: { requestId },
        orderBy: { entidadeId: "asc" },
      });
      expect(audits).toHaveLength(2);
      const records = await repository.findManyByKeys(Object.values(keys));
      for (const audit of audits) {
        const record = records.find((item) => item.id === audit.entidadeId)!;
        expect(audit.usuarioId).toBe(actor.id);
        expect(audit.dadosAnteriores).toEqual({
          valor: record.chave === keys.meses ? before.meses : before.alcance,
        });
        expect(audit.dadosNovos).toEqual({ valor: record.valor });
        expect(audit.versaoEntidade).toBe(record.versao);
      }
      expect(
        await db.auditoria.findMany({
          where: { id: { in: historical.map((record) => record.id) } },
          orderBy: { id: "asc" },
        }),
      ).toEqual(historical);
      await expect(
        service.update(
          {
            prazo: "2_ANOS",
            versaoPrazo: before.versaoPrazo,
            versaoAlcance: before.versaoAlcance,
          },
          randomUUID(),
        ),
      ).rejects.toMatchObject({ code: "CONFIGURACAO_CONFLITO_VERSAO" });
      expect(await service.read()).toEqual(saved);
      // Subsequent edit defaults to new records, even after a retroactive choice.
      const next = await service.update(
        {
          prazo: "1_ANO",
          versaoPrazo: saved.versaoPrazo,
          versaoAlcance: saved.versaoAlcance,
        },
        randomUUID(),
      );
      expect(next).toMatchObject({ meses: 12, alcance: "NOVOS_REGISTROS" });
    });
  });
  it("falha na segunda auditoria desfaz as duas configurações e a primeira auditoria", async () => {
    await withAdminTransferFixture(async (db) => {
      const actor = await db.usuario.create({
        data: {
          authUserId: randomUUID(),
          email: `rollback-${randomUUID()}@example.test`,
          tipoUsuario: "ADMIN",
          status: "INATIVO",
        },
      });
      const base = new PrismaConfiguracaoRepository(db);
      let audits = 0;
      const repository: ConfiguracaoRepository = {
        findManyByKeys: (chaves) => base.findManyByKeys(chaves),
        withTransaction: (work) =>
          base.withTransaction((tx) =>
            work(
              new Proxy(tx, {
                get(target, key) {
                  if (key === "createAudit")
                    return async (
                      input: Parameters<typeof tx.createAudit>[0],
                    ) => {
                      audits++;
                      // A real FK failure after the first audit has been inserted.
                      return target.createAudit({
                        ...input,
                        usuarioId: audits === 2 ? randomUUID() : actor.id,
                      });
                    };
                  const value = Reflect.get(target, key);
                  return typeof value === "function"
                    ? value.bind(target)
                    : value;
                },
              }),
            ),
          ),
      };
      const service = new AuditoriaPolicyService(repository, async () => ({
        usuarioId: actor.id,
      }));
      const before = await base.findManyByKeys(Object.values(keys));
      const policy = await service.read();
      const requestId = randomUUID();
      await expect(
        service.update(
          {
            prazo: "5_ANOS",
            versaoPrazo: policy.versaoPrazo,
            versaoAlcance: policy.versaoAlcance,
          },
          requestId,
        ),
      ).rejects.toThrow();
      expect(audits).toBe(2);
      expect(await base.findManyByKeys(Object.values(keys))).toEqual(before);
      expect(await db.auditoria.count({ where: { requestId } })).toBe(0);
    });
  });
  it("aguarda o lock de uma edição concorrente antes de ler/gravar, sem escrita parcial visível", async () => {
    const connectionString = localDatabaseUrl(
      process.env.TEST_DATABASE_URL,
      "test",
    );
    const holder = new Client({
      connectionString,
      options: "-c search_path=test",
    });
    const rollback = new Error("ROLLBACK_POLICY_PROBE");
    const base = new PrismaConfiguracaoRepository(prismaTest);
    const before = await base.findManyByKeys(Object.values(keys));
    let attempted!: () => void;
    const lockAttempted = new Promise<void>((resolve) => {
      attempted = resolve;
    });
    let pid: number | undefined;
    let pending: Promise<unknown> | undefined;
    let settled = false;
    try {
      await holder.connect();
      await holder.query("BEGIN");
      const key = Object.values(keys).sort()[0];
      const holderPid = (await holder.query("SELECT pg_backend_pid() AS pid"))
        .rows[0].pid;
      await holder.query(
        "SELECT pg_advisory_xact_lock(hashtextextended($1,0))",
        [`admin:configuracao:${key}`],
      );
      pending = withAdminTransferFixture(async (db) => {
        const [connection] = await db.$queryRaw<
          Array<{ pid: number }>
        >`SELECT pg_backend_pid() AS pid`;
        pid = connection.pid;
        const actor = await db.usuario.create({
          data: {
            authUserId: randomUUID(),
            email: `concorrencia-retencao-${randomUUID()}@example.test`,
            tipoUsuario: "ADMIN",
            status: "INATIVO",
          },
        });
        const repo = new PrismaConfiguracaoRepository(db);
        const service = new AuditoriaPolicyService(
          {
            findManyByKeys: (chaves) => repo.findManyByKeys(chaves),
            withTransaction: (work) =>
              repo.withTransaction(async (tx) => {
                attempted();
                const result = await work(tx);
                expect(result).toMatchObject({ meses: 24 });
                throw rollback;
              }),
          },
          async () => ({ usuarioId: actor.id }),
        );
        const policy = await service.read();
        await expect(
          service.update(
            {
              prazo: "2_ANOS",
              versaoPrazo: policy.versaoPrazo,
              versaoAlcance: policy.versaoAlcance,
            },
            randomUUID(),
          ),
        ).rejects.toBe(rollback);
      }).finally(() => {
        settled = true;
      });
      await lockAttempted;
      let blocked = false;
      for (let attempt = 0; attempt < 50; attempt++) {
        blocked = (
          await holder.query(
            "SELECT $1::int = ANY(pg_blocking_pids($2::int)) AS blocked",
            [holderPid, pid],
          )
        ).rows[0].blocked;
        if (blocked) break;
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      expect(blocked).toBe(true);
      expect(settled).toBe(false);
      expect(await base.findManyByKeys(Object.values(keys))).toEqual(before);
      await holder.query("ROLLBACK");
      await pending;
      expect(await base.findManyByKeys(Object.values(keys))).toEqual(before);
    } finally {
      await holder.query("ROLLBACK").catch(() => {});
      await pending;
      await holder.end();
    }
  });
});
