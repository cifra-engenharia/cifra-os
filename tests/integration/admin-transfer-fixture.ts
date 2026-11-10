import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { prismaTest } from "@/core/database/prisma-test";

/** Each logical repository transaction has a savepoint and checks deferred
 * constraints. The outer transaction is always rolled back, including the
 * sole synthetic Admin. Teardown must never disable the last-Admin trigger. */
export async function withAdminTransferFixture(
  work: (db: PrismaClient) => Promise<void>,
  options: { isolateAdmin?: boolean; client?: PrismaClient } = {},
) {
  const rollback = new Error("ROLLBACK_FIXTURE");
  try {
    await (options.client ?? prismaTest).$transaction(
      async (tx) => {
        // Only this uncommitted transaction sees the old Admin as inactive.
        // Real constraints remain enabled; every path rolls the change back.
        if (options.isolateAdmin) {
          await tx.usuario.updateMany({
            where: { tipoUsuario: "ADMIN", status: "ATIVO" },
            data: { status: "INATIVO" },
          });
        }
        let sequence = 0;
        let queue: Promise<unknown> = Promise.resolve();
        const transaction = <T>(
          fn: (tx: Prisma.TransactionClient) => Promise<T>,
        ): Promise<T> => {
          const execute = async () => {
            const name = `fixture_${++sequence}`;
            await tx.$executeRawUnsafe(`SAVEPOINT ${name}`);
            try {
              const result = await fn(tx);
              await tx.$executeRawUnsafe("SET CONSTRAINTS ALL IMMEDIATE");
              await tx.$executeRawUnsafe("SET CONSTRAINTS ALL DEFERRED");
              await tx.$executeRawUnsafe(`RELEASE SAVEPOINT ${name}`);
              return result;
            } catch (error) {
              await tx.$executeRawUnsafe(`ROLLBACK TO SAVEPOINT ${name}`);
              await tx.$executeRawUnsafe(`RELEASE SAVEPOINT ${name}`);
              throw error;
            }
          };
          const result = queue.then(execute);
          queue = result.catch(() => {});
          return result;
        };
        const db = new Proxy(tx, {
          get(target, key) {
            if (key === "$transaction") return transaction;
            const value = Reflect.get(target, key);
            return typeof value === "function" ? value.bind(target) : value;
          },
        }) as unknown as PrismaClient;
        await work(db);
        throw rollback;
      },
      { timeout: 120000, maxWait: 5000 },
    );
  } catch (error) {
    if (error !== rollback) throw error;
  }
}

/** Lifecycle adapter for existing authentication suites: their sole Admin
 * fixtures are rolled back rather than deleted in a committed transaction. */
export function withIsolatedAdminFixture(
  work: (db: PrismaClient) => Promise<void>,
) {
  return withAdminTransferFixture(work, { isolateAdmin: true });
}

export function createRollbackTestDatabase(
  options: { isolateAdmin?: boolean; client?: PrismaClient } = {},
) {
  let active: PrismaClient | null = null;
  let finish: (() => void) | undefined;
  let completion: Promise<void> | undefined;
  const database = new Proxy(prismaTest, {
    get(target, key) {
      if (key === "$disconnect") return target.$disconnect.bind(target);
      if (!active) throw new Error("Fixture transacional não iniciada.");
      const value = Reflect.get(active, key);
      return typeof value === "function" ? value.bind(active) : value;
    },
  });
  return {
    database,
    async begin() {
      let ready!: () => void;
      let rejectReady!: (error: unknown) => void;
      const started = new Promise<void>((resolve, reject) => {
        ready = resolve;
        rejectReady = reject;
      });
      completion = withAdminTransferFixture(async (db) => {
        active = db;
        const done = new Promise<void>((resolve) => {
          finish = resolve;
        });
        ready();
        await done;
      }, options);
      void completion.catch(rejectReady);
      await started;
    },
    async rollback() {
      finish?.();
      try {
        await completion;
      } finally {
        active = null;
        finish = undefined;
        completion = undefined;
      }
    },
  };
}
