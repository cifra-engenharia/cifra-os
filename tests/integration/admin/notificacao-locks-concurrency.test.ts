import { randomUUID } from "node:crypto";
import { afterAll, expect, it } from "vitest";
import { prismaTest } from "@/core/database/prisma-test";
import type { PrismaClient } from "@/generated/prisma/client";
import { PrismaEventoNotificacaoRepository } from "@/modules/admin/notificacoes/eventos.repository";
import { PrismaConfiguracaoRepository } from "@/modules/admin/configuracoes/configuracoes.repository";
import { EventoNotificacaoService } from "@/modules/admin/notificacoes/eventos.service";
import { ConfiguracaoService } from "@/modules/admin/configuracoes/configuracoes.service";
import {
  CONFIGURACOES_CATALOGO,
  NOTIFICACOES_RH_EMAILS,
} from "@/modules/admin/configuracoes/configuracoes.catalog";

afterAll(() => prismaTest.$disconnect());

it.each(["evento", "configuracao"] as const)(
  "service de %s bloqueia antes da leitura em conexões PostgreSQL independentes",
  async (kind) => {
    const key = kind === "evento" ? randomUUID() : NOTIFICACOES_RH_EMAILS;
    const rollback = new Error("ROLLBACK_LOCK_FIXTURE");
    let release!: () => void;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    let firstReady!: (pid: number) => void;
    let secondReady!: (pid: number) => void;
    const firstPid = new Promise<number>((resolve) => {
      firstReady = resolve;
    });
    const secondPid = new Promise<number>((resolve) => {
      secondReady = resolve;
    });
    let secondEntered = false;

    async function worker(first: boolean) {
      try {
        await prismaTest.$transaction(
          async (raw) => {
            const [{ pid }] = await raw.$queryRaw<
              Array<{ pid: number }>
            >`SELECT pg_backend_pid() AS pid`;
            // Each worker owns a real, distinct PostgreSQL transaction. Bind the
            // repository to it without the single-connection fixture's JS queue.
            const client = new Proxy(raw, {
              get(target, prop) {
                if (prop === "$transaction")
                  return (fn: (tx: typeof raw) => Promise<unknown>) => fn(raw);
                const value = Reflect.get(target, prop);
                return typeof value === "function" ? value.bind(target) : value;
              },
            }) as unknown as PrismaClient;
            let acquired = false;
            function observe<
              T extends { acquireLock(key: string): Promise<void> },
            >(tx: T): T {
              return new Proxy(tx, {
                get(target, prop) {
                  const value = Reflect.get(target, prop);
                  if (prop === "acquireLock")
                    return async (lock: string) => {
                      expect(lock).toBe(key);
                      await target.acquireLock(lock);
                      acquired = true;
                      if (first) {
                        firstReady(pid);
                        await held;
                      } else secondEntered = true;
                    };
                  if (
                    (prop === "findById" || prop === "findByKey") &&
                    typeof value === "function"
                  )
                    return async (...args: unknown[]) => {
                      expect(acquired).toBe(true);
                      await value.apply(target, args);
                      // End after the real locked read: never change shared settings
                      // or create notifications for an existing Admin.
                      throw rollback;
                    };
                  return typeof value === "function"
                    ? value.bind(target)
                    : value;
                },
              });
            }
            if (!first) secondReady(pid);
            if (kind === "evento") {
              const repository = new PrismaEventoNotificacaoRepository(client);
              await new EventoNotificacaoService({
                findById: repository.findById.bind(repository),
                withTransaction: (operation) =>
                  repository.withTransaction((tx) => operation(observe(tx))),
              }).registrar(
                {
                  eventoId: key,
                  tipo: "ADMIN_RECUPERADO",
                  alvoId: randomUUID(),
                  ocorridoEm: new Date(),
                },
                { actorId: null, requestId: randomUUID() },
              );
            } else {
              const repository = new PrismaConfiguracaoRepository(client);
              const usuarioId = randomUUID();
              await new ConfiguracaoService(
                CONFIGURACOES_CATALOGO,
                {
                  findManyByKeys: repository.findManyByKeys.bind(repository),
                  withTransaction: (operation) =>
                    repository.withTransaction((tx) => operation(observe(tx))),
                },
                async () => ({ usuarioId }),
              ).update(
                {
                  chave: key,
                  valor: "rh@cifraengenharia.com.br",
                  versao: null,
                },
                { usuarioId, requestId: randomUUID() },
              );
            }
            throw rollback;
          },
          { timeout: 15000, maxWait: 5000 },
        );
      } catch (error) {
        if (error !== rollback) throw error;
      }
    }
    const first = worker(true);
    let second: Promise<void> | undefined;
    try {
      const owner = await Promise.race([
        firstPid,
        first.then(() => {
          throw new Error("Primeira transação terminou antes do lock");
        }),
      ]);
      second = worker(false);
      const waiter = await Promise.race([
        secondPid,
        second.then(() => {
          throw new Error("Segunda transação terminou antes do lock");
        }),
      ]);
      expect(owner).not.toBe(waiter);
      let blocked = false;
      const deadline = Date.now() + 5000;
      while (Date.now() < deadline) {
        const [row] = await prismaTest.$queryRaw<
          Array<{ blocked: boolean }>
        >`SELECT ${owner}::int = ANY(pg_blocking_pids(${waiter}::int)) AS blocked`;
        if (row.blocked) {
          blocked = true;
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      expect(blocked).toBe(true);
      expect(secondEntered).toBe(false);
      release();
      await Promise.all([first, second]);
      expect(secondEntered).toBe(true);
    } finally {
      release();
      await Promise.allSettled([first, ...(second ? [second] : [])]);
    }
  },
);
