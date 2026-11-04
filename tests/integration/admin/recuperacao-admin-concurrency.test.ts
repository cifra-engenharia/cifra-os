import { randomInt, randomUUID } from "node:crypto";
import { Client } from "pg";
import { afterAll, describe, expect, it, vi } from "vitest";
import type { Prisma } from "@/generated/prisma/client";
import { prismaTest } from "@/core/database/prisma-test";
import { localDatabaseUrl } from "@/core/database/environment";
import { PrismaAdminRecoveryRepository } from "@/modules/admin/recuperacao-admin/recuperacao-admin.repository";
import { PrismaAdminTransferRepository } from "@/modules/admin/substituicao-admin/substituicao-admin.repository";
import { PrismaTemporaryPasswordRepository } from "@/modules/auth/senha-temporaria/temporary-password.repository";
import { createFuncionarioPessoaData } from "../funcionario-fixtures";

afterAll(() => prismaTest.$disconnect());
describe("DAN-38 / locks entre conexões reais", () => {
  it("troca obrigatória aguarda admin.transfer sem reter o lock de credencial", async () => {
    const probe = new Client({
      connectionString: localDatabaseUrl(process.env.TEST_DATABASE_URL, "test"),
      options: "-c search_path=test",
      statement_timeout: 5000,
    });
    const requestId = randomUUID();
    const funcionario = await prismaTest.funcionario.create({
      data: {
        ...createFuncionarioPessoaData(),
        cpf: String(randomInt(10_000_000_000, 99_999_999_999)),
      },
    });
    const user = await prismaTest.usuario.create({
      data: {
        authUserId: randomUUID(),
        email: `${randomUUID()}@cifraengenharia.com.br`,
        funcionarioId: funcionario.id,
        status: "ATIVO",
        trocaSenhaObrigatoria: true,
      },
    });
    const sessionId = randomUUID();
    await prismaTest.sessaoAplicacao.create({
      data: {
        sessionId,
        usuarioId: user.id,
        iniciadaEm: new Date(),
        ultimaAtividadeEm: new Date(),
        timeoutInatividadeMinutos: 240,
        duracaoMaximaHoras: 8,
      },
    });
    let changing: Promise<void> | undefined;
    try {
      await probe.connect();
      await probe.query("BEGIN");
      await probe.query(
        "SELECT pg_advisory_xact_lock(hashtextextended('admin.transfer',0))",
      );
      let notifyStarted!: (pid: number) => void;
      const started = new Promise<number>((resolve) => {
        notifyStarted = resolve;
      });
      const worker = new Proxy(prismaTest, {
        get(target, key) {
          if (key === "$transaction")
            return (work: (tx: Prisma.TransactionClient) => Promise<unknown>) =>
              target.$transaction(async (tx) => {
                const [backend] = await tx.$queryRaw<
                  Array<{ pid: number }>
                >`SELECT pg_backend_pid() AS pid`;
                notifyStarted(backend.pid);
                return work(tx);
              });
          const value = Reflect.get(target, key);
          return typeof value === "function" ? value.bind(target) : value;
        },
      });
      let finished = false;
      changing = new PrismaTemporaryPasswordRepository(
        worker,
      ).clearMandatoryChange(user.id, sessionId, requestId);
      void changing.then(
        () => {
          finished = true;
        },
        () => {
          finished = true;
        },
      );
      // Establish the transaction/backend before probing; pool startup is not
      // evidence of waiting for a lock. Inspect the actual blocker, not SQL text.
      const workerPid = await Promise.race([
        started,
        changing.then(() => {
          throw new Error("Troca concluiu antes de aguardar o mutex.");
        }),
      ]);
      await vi.waitFor(
        async () => {
          const { rows } = await probe.query(
            "SELECT pg_backend_pid() = ANY(pg_blocking_pids($1::integer)) AS waiting",
            [workerPid],
          );
          expect(rows[0].waiting).toBe(true);
          expect(finished).toBe(false);
        },
        { timeout: 5000, interval: 20 },
      );
      expect(finished).toBe(false);
      // A change waiting for the mutex must not own user lock (old inversion).
      expect(
        (
          await probe.query(
            "SELECT pg_try_advisory_xact_lock(hashtextextended($1,0)) AS locked",
            [`temporary-password:user:${user.id}`],
          )
        ).rows[0].locked,
      ).toBe(true);
      await probe.query("ROLLBACK");
      await changing;
      expect(
        await prismaTest.usuario.findUnique({ where: { id: user.id } }),
      ).toMatchObject({ trocaSenhaObrigatoria: false });
    } finally {
      await probe.query("ROLLBACK");
      await probe.end();
      await changing?.catch(() => {});
      await prismaTest.auditoria.deleteMany({ where: { requestId } });
      await prismaTest.sessaoAplicacao.deleteMany({
        where: { usuarioId: user.id },
      });
      await prismaTest.usuario.delete({ where: { id: user.id } });
      await prismaTest.funcionario.delete({ where: { id: funcionario.id } });
    }
  });
  it("serializa recuperações, substituições e emissões para o mesmo usuário", async () => {
    const probe = new Client({
      connectionString: localDatabaseUrl(process.env.TEST_DATABASE_URL, "test"),
      options: "-c search_path=test",
      statement_timeout: 5000,
    });
    await probe.connect();
    const userId = randomUUID();
    try {
      await probe.query("BEGIN");
      await new PrismaAdminRecoveryRepository(prismaTest).transaction(
        async (tx) => {
          expect(
            (
              await probe.query(
                "SELECT pg_try_advisory_xact_lock(hashtextextended('admin.transfer',0)) AS locked",
              )
            ).rows[0].locked,
          ).toBe(false);
          await tx.credentials.lock(`user:${userId}`);
          expect(
            (
              await probe.query(
                "SELECT pg_try_advisory_xact_lock(hashtextextended($1,0)) AS locked",
                [`temporary-password:user:${userId}`],
              )
            ).rows[0].locked,
          ).toBe(false);
        },
      );
      expect(
        (
          await probe.query(
            "SELECT pg_try_advisory_xact_lock(hashtextextended('admin.transfer',0)) AS locked",
          )
        ).rows[0].locked,
      ).toBe(true);
      expect(
        (
          await probe.query(
            "SELECT pg_try_advisory_xact_lock(hashtextextended($1,0)) AS locked",
            [`temporary-password:user:${userId}`],
          )
        ).rows[0].locked,
      ).toBe(true);
      await probe.query("ROLLBACK");
      await new PrismaAdminTransferRepository(prismaTest).transaction(
        async () => {
          await probe.query("BEGIN");
          expect(
            (
              await probe.query(
                "SELECT pg_try_advisory_xact_lock(hashtextextended('admin.transfer',0)) AS locked",
              )
            ).rows[0].locked,
          ).toBe(false);
          await probe.query("ROLLBACK");
        },
      );
    } finally {
      await probe.query("ROLLBACK");
      await probe.end();
    }
  });
});
