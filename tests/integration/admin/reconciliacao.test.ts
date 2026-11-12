import { randomInt, randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";
import { prismaTest } from "@/core/database/prisma-test";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { PrismaReconciliacaoRepository } from "@/modules/admin/reconciliacao/reconciliacao.repository";
import { ReconciliacaoService } from "@/modules/admin/reconciliacao/reconciliacao.service";
import {
  PrismaAdminTransferRepository,
  PrismaAdminTransferTransaction,
} from "@/modules/admin/substituicao-admin/substituicao-admin.repository";
import { AdminTransferService } from "@/modules/admin/substituicao-admin/substituicao-admin.service";
import { TemporaryPasswordHmac } from "@/modules/auth/senha-temporaria/credential";
import { PrismaUsuarioEmailRepository } from "@/modules/admin/usuarios/usuario-email.repository";
import { UsuarioEmailService } from "@/modules/admin/usuarios/usuario-email.service";
import { PendenciaService } from "@/modules/admin/pendencias/pendencias.service";
import { PrismaPendenciaRepository } from "@/modules/admin/pendencias/pendencias.repository";
import { createFuncionarioPessoaData } from "../funcionario-fixtures";
import type { Entrada } from "@/modules/admin/reconciliacao/reconciliacao.contracts";

// Nested savepoints model the durable steps. The outer fixture rolls everything
// back, including the temporary Admin handover; no guard or data is removed.
async function fixture(
  work: (f: Awaited<ReturnType<typeof prepare>>) => Promise<void>,
) {
  const rollback = new Error("ROLLBACK_DAN47");
  try {
    await prismaTest.$transaction(
      async (tx) => {
        let sequence = 0;
        const db = new Proxy(tx, {
          get(target, key) {
            if (key === "$transaction")
              return async <T>(
                fn: (t: Prisma.TransactionClient) => Promise<T>,
                options?: { timeout?: number },
              ) => {
                // The email mutex uses a separate connection in production. Its
                // rollback must not undo independently committed logical steps.
                if (options?.timeout === 600000) return fn(tx);
                const savepoint = `reconciliation_${++sequence}`;
                await tx.$executeRawUnsafe(`SAVEPOINT ${savepoint}`);
                try {
                  const result = await fn(tx);
                  await tx.$executeRawUnsafe("SET CONSTRAINTS ALL IMMEDIATE");
                  await tx.$executeRawUnsafe("SET CONSTRAINTS ALL DEFERRED");
                  await tx.$executeRawUnsafe(`RELEASE SAVEPOINT ${savepoint}`);
                  return result;
                } catch (error) {
                  await tx.$executeRawUnsafe(
                    `ROLLBACK TO SAVEPOINT ${savepoint}`,
                  );
                  await tx.$executeRawUnsafe(`RELEASE SAVEPOINT ${savepoint}`);
                  throw error;
                }
              };
            const value = Reflect.get(target, key);
            return typeof value === "function" ? value.bind(target) : value;
          },
        }) as unknown as PrismaClient;
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended('admin.transfer', 0))`;
        await work(await prepare(db));
        throw rollback;
      },
      { timeout: 60000 },
    );
  } catch (error) {
    if (error !== rollback) throw error;
  }
}
async function prepare(db: PrismaClient) {
  await db.usuario.updateMany({
    where: { tipoUsuario: "ADMIN", status: "ATIVO" },
    data: { status: "INATIVO" },
  });
  const actor = await db.usuario.create({
    data: {
      authUserId: randomUUID(),
      email: `${randomUUID()}@cifraengenharia.com.br`,
      tipoUsuario: "ADMIN",
      status: "ATIVO",
    },
  });
  const employee = await db.funcionario.create({
    data: {
      ...createFuncionarioPessoaData(),
      cpf: randomInt(10000000000, 99999999999).toString(),
    },
  });
  const user = await db.usuario.create({
    data: {
      authUserId: randomUUID(),
      email: `${randomUUID()}@cifraengenharia.com.br`,
      tipoUsuario: "REGULAR",
      status: "ATIVO",
      funcionarioId: employee.id,
      bloqueioTecnicoEmail: true,
    },
  });
  const op = await db.alteracaoEmailUsuario.create({
    data: {
      id: randomUUID(),
      usuarioId: user.id,
      authUserId: user.authUserId,
      executorId: actor.id,
      requestId: randomUUID(),
      emailAnterior: user.email,
      emailNovo: `${randomUUID()}@cifraengenharia.com.br`,
      versao: user.versao,
      status: "INCONSISTENTE",
      tentativasAuth: 3,
      tentativasBanco: 3,
      tentativasCompensacao: 3,
    },
  });
  let authEmail = op.emailNovo;
  let marker: string | null = null;
  const emailAuth = {
    state: vi.fn(async () => ({ email: authEmail, tentativaId: marker })),
    email: vi.fn(async () => authEmail),
    update: vi.fn(async (_id: string, value: string, tentativaId?: string) => {
      authEmail = value;
      marker = tentativaId ?? null;
    }),
  };
  let identity: {
    id: string;
    email: string;
    operacaoId: string;
    senhaTentativaId: string | null;
  } | null = null;
  const transferAuth = {
    identity: vi.fn(async () => identity),
    create: vi.fn(
      async (r: { id: string; authUserId: string; email: string }) => {
        identity = {
          id: r.authUserId,
          email: r.email,
          operacaoId: r.id,
          senhaTentativaId: null,
        };
      },
    ),
    delete: vi.fn(async () => {
      identity = null;
    }),
    password: vi.fn(),
  };
  const repository = new PrismaReconciliacaoRepository(db);
  const service = new ReconciliacaoService(
    repository,
    emailAuth,
    transferAuth,
    async () => ({ usuarioId: actor.id }),
  );
  const input: Entrada = {
    id: randomUUID(),
    origem: "EMAIL",
    operacaoId: op.id,
    acao: "CONCLUIR_EMAIL",
    versao: 1,
    confirmado: true,
  };
  return {
    db,
    actor,
    user,
    op,
    emailAuth,
    transferAuth,
    repository,
    service,
    input,
    setEmail: (value: string) => {
      authEmail = value;
    },
    setIdentity: (v: typeof identity) => {
      identity = v;
    },
  };
}
afterAll(() => prismaTest.$disconnect());
describe("DAN-47 banco local test", () => {
  it.each(["CONCLUIR_EMAIL", "RESTAURAR_EMAIL"] as const)(
    "DAN-61: produtor interrompido, %s e replay original preservam resultado e histórico",
    async (acao) =>
      fixture(async (f) => {
        await f.db.alteracaoEmailUsuario.update({
          where: { id: f.op.id },
          data: {
            status: "PREPARADA",
            tentativasAuth: 0,
            tentativasBanco: 0,
            tentativasCompensacao: 0,
          },
        });
        f.setEmail(f.op.emailAnterior);
        const write = f.emailAuth.update.getMockImplementation()!;
        f.emailAuth.update.mockImplementationOnce(async (...args) => {
          await write(...args);
          throw new Error("RESPOSTA_PERDIDA");
        });
        f.emailAuth.state.mockRejectedValueOnce(
          new Error("CONSULTA_INDISPONIVEL"),
        );
        const authorize = vi.fn(async () => ({ usuarioId: f.actor.id }));
        const original = new UsuarioEmailService(
          new PrismaUsuarioEmailRepository(f.db),
          f.emailAuth,
          authorize,
          async () => {},
        );
        const request = {
          operacaoId: f.op.id,
          emailAnterior: f.op.emailAnterior,
          emailNovo: f.op.emailNovo,
          versao: f.op.versao,
          confirmado: true,
        };
        await expect(
          original.save(f.user.id, request, randomUUID()),
        ).rejects.toMatchObject({ code: "INCONSISTENTE" });
        expect(f.emailAuth.update).toHaveBeenCalledTimes(1);
        expect(
          await f.db.usuario.findUnique({ where: { id: f.user.id } }),
        ).toMatchObject({ bloqueioTecnicoEmail: true });
        const input = { ...f.input, acao };
        await expect(
          f.service.execute(input, randomUUID()),
        ).resolves.toMatchObject({ resultado: "CONCLUIDA" });
        const snapshot = async () => ({
          operation: await f.db.alteracaoEmailUsuario.findUnique({
            where: { id: f.op.id },
          }),
          user: await f.db.usuario.findUnique({ where: { id: f.user.id } }),
          audits: await f.db.auditoria.count(),
          histories: await f.db.historicoPendenciaAdministrativa.count(),
          attempts: await f.db.tentativaReconciliacao.count(),
        });
        const before = await snapshot();
        const writes = f.emailAuth.update.mock.calls.length;
        for (let i = 0; i < 2; i++) {
          if (acao === "CONCLUIR_EMAIL") {
            await expect(
              original.save(f.user.id, request, randomUUID()),
            ).resolves.toMatchObject({
              resultado: "CONCLUIDA",
              email: f.op.emailNovo,
            });
          } else {
            await expect(
              original.save(f.user.id, request, randomUUID()),
            ).rejects.toMatchObject({ code: "COMPENSADA" });
          }
          await f.service.execute(input, randomUUID());
        }
        await expect(
          original.save(
            f.user.id,
            {
              ...request,
              emailNovo: `outro-${randomUUID()}@cifraengenharia.com.br`,
            },
            randomUUID(),
          ),
        ).rejects.toMatchObject({ code: "CONFLITO" });
        authorize.mockResolvedValueOnce({ usuarioId: randomUUID() });
        await expect(
          original.save(f.user.id, request, randomUUID()),
        ).rejects.toMatchObject({ code: "CONFLITO" });
        authorize.mockRejectedValueOnce(new Error("ACESSO_REVOGADO"));
        await expect(
          original.save(f.user.id, request, randomUUID()),
        ).rejects.toThrow("ACESSO_REVOGADO");
        expect(await snapshot()).toEqual(before);
        expect(f.emailAuth.update).toHaveBeenCalledTimes(writes);
        expect(before.operation).toMatchObject({
          tentativasAuth: 1,
          authEscritaIncerta: false,
        });
        expect(before.user).toMatchObject({ bloqueioTecnicoEmail: false });
      }),
  );
  it("DAN-61: reconciliação prepara identidade e produtor retoma sem recriar conta ou recuperar senha", async () =>
    fixture(async (f) => {
      const now = new Date();
      const op = await f.db.substituicaoAdmin.create({
        data: {
          id: randomUUID(),
          adminOrigemId: f.actor.id,
          authUserId: randomUUID(),
          email: `${randomUUID()}@cifraengenharia.com.br`,
          createdAt: now,
          expiraEm: new Date(+now + 86400000),
          requestId: randomUUID(),
        },
      });
      const input: Entrada = {
        ...f.input,
        origem: "SUBSTITUICAO",
        operacaoId: op.id,
        acao: "RETOMAR_SUBSTITUICAO",
      };
      await f.service.inspect("SUBSTITUICAO", op.id);
      await f.service.execute(input, randomUUID());
      expect(f.transferAuth.create).toHaveBeenCalledTimes(1);
      const authorize = vi.fn(async () => ({ usuarioId: f.actor.id }));
      const original = new AdminTransferService(
        new PrismaAdminTransferRepository(f.db),
        f.transferAuth,
        {
          getTemporaryPasswordPolicy: async () => ({
            validadeMinutos: 30,
            tentativasMaximas: 3,
          }),
          getSessionPolicy: async () => ({
            timeoutInatividadeMinutos: 240,
            duracaoMaximaHoras: 8,
          }),
          validatePassword: async () => {},
        },
        authorize,
        new TemporaryPasswordHmac(() => Buffer.alloc(32, 41)),
        () => now,
        async () => {},
      );
      const request = {
        operacaoId: op.id,
        email: op.email,
        confirmacaoEmail: op.email,
      };
      const issued = await original.start(request);
      expect(issued.password).toEqual(expect.any(String));
      expect(issued.operation.status).toBe("PRONTA");
      const before = await f.db.substituicaoAdmin.findUnique({
        where: { id: op.id },
      });
      const audits = await f.db.auditoria.count();
      await expect(original.start(request)).resolves.not.toHaveProperty(
        "password",
      );
      await f.service.execute(input, randomUUID());
      await expect(
        original.start({
          ...request,
          email: "outro@cifraengenharia.com.br",
          confirmacaoEmail: "outro@cifraengenharia.com.br",
        }),
      ).rejects.toMatchObject({ code: "CONFLITO" });
      authorize.mockRejectedValueOnce(new Error("ACESSO_REVOGADO"));
      await expect(original.start(request)).rejects.toThrow("ACESSO_REVOGADO");
      expect(
        await f.db.substituicaoAdmin.findUnique({ where: { id: op.id } }),
      ).toEqual(before);
      expect(await f.db.auditoria.count()).toBe(audits);
      expect(f.transferAuth.create).toHaveBeenCalledTimes(1);
      expect(f.transferAuth.password).not.toHaveBeenCalled();
      expect(f.transferAuth.delete).not.toHaveBeenCalled();
      expect(
        await f.db.usuario.count({
          where: { tipoUsuario: "ADMIN", status: "ATIVO" },
        }),
      ).toBe(1);
    }));
  it.each(["CONCLUIR_EMAIL", "RESTAURAR_EMAIL"] as const)(
    "%s é atômica, auditada e idempotente",
    async (acao) =>
      fixture(async (f) => {
        await f.db.sessaoAplicacao.create({
          data: {
            sessionId: randomUUID(),
            usuarioId: f.user.id,
            iniciadaEm: new Date(),
            ultimaAtividadeEm: new Date(),
            timeoutInatividadeMinutos: 240,
            duracaoMaximaHoras: 8,
          },
        });
        const input = { ...f.input, acao };
        const result = await f.service.execute(input, randomUUID());
        expect(result.resultado).toBe("CONCLUIDA");
        const user = await f.db.usuario.findUniqueOrThrow({
          where: { id: f.user.id },
        });
        expect(user.bloqueioTecnicoEmail).toBe(false);
        expect(user.email).toBe(
          acao === "CONCLUIR_EMAIL" ? f.op.emailNovo : f.op.emailAnterior,
        );
        expect(
          await f.db.sessaoAplicacao.count({ where: { usuarioId: user.id } }),
        ).toBe(acao === "CONCLUIR_EMAIL" ? 0 : 1);
        expect(
          await f.db.tentativaReconciliacao.count({
            where: { operacaoId: f.op.id },
          }),
        ).toBe(1);
        const audits = await f.db.auditoria.count({
          where: { entidade: "RECONCILIACAO", entidadeId: input.id },
        });
        await f.service.execute(input, randomUUID());
        expect(
          await f.db.auditoria.count({
            where: { entidade: "RECONCILIACAO", entidadeId: input.id },
          }),
        ).toBe(audits);
        const op = await f.db.alteracaoEmailUsuario.findUniqueOrThrow({
          where: { id: f.op.id },
        });
        expect([
          op.tentativasAuth,
          op.tentativasBanco,
          op.tentativasCompensacao,
        ]).toEqual([3, 3, 3]);
        expect(
          await f.db.pendenciaAdministrativa.findFirst({
            where: { alvo: f.user.id },
          }),
        ).toMatchObject({ status: "RESOLVIDA" });
        expect(
          await f.db.usuario.count({
            where: { tipoUsuario: "ADMIN", status: "ATIVO" },
          }),
        ).toBe(1);
      }),
  );
  it("detecção cria uma pendência crítica sem duplicação", async () =>
    fixture(async (f) => {
      await f.db.alteracaoEmailUsuario.update({
        where: { id: f.op.id },
        data: { status: "PREPARADA" },
      });
      await f.service.inspect("EMAIL", f.op.id);
      await f.service.inspect("EMAIL", f.op.id);
      expect(
        await f.db.pendenciaAdministrativa.findFirst({
          where: { alvo: f.user.id },
        }),
      ).toMatchObject({ prioridade: "CRITICA", contadorRecorrencia: 1 });
      expect(
        await f.db.alteracaoEmailUsuario.findUnique({ where: { id: f.op.id } }),
      ).toMatchObject({ status: "INCONSISTENTE" });
    }));
  it("falha de auditoria desfaz desbloqueio, resolução e resultado", async () =>
    fixture(async (f) => {
      await f.service.inspect("EMAIL", f.op.id);
      const create = f.db.auditoria.create.bind(f.db.auditoria);
      const spy = vi
        .spyOn(f.db.auditoria, "create")
        .mockImplementation((args) => {
          if (
            args.data.entidade === "RECONCILIACAO" &&
            args.data.acao === "RESOLUCAO"
          )
            throw new Error("FALHA_AUDITORIA_SINTETICA");
          return create(args);
        });
      try {
        await expect(f.service.execute(f.input, randomUUID())).rejects.toThrow(
          "FALHA_AUDITORIA_SINTETICA",
        );
      } finally {
        spy.mockRestore();
      }
      expect(
        await f.db.usuario.findUnique({ where: { id: f.user.id } }),
      ).toMatchObject({ bloqueioTecnicoEmail: true, email: f.user.email });
      expect(
        await f.db.tentativaReconciliacao.findUnique({
          where: { id: f.input.id },
        }),
      ).toMatchObject({ resultado: null });
      expect((await f.service.execute(f.input, randomUUID())).resultado).toBe(
        "CONCLUIDA",
      );
    }));
  it("incerteza bloqueia outra chave e retoma sem repetir Auth", async () =>
    fixture(async (f) => {
      f.setEmail(f.op.emailAnterior);
      f.emailAuth.update.mockRejectedValue(new Error("timeout sintético"));
      expect((await f.service.execute(f.input, randomUUID())).resultado).toBe(
        "INCERTA",
      );
      await expect(
        f.service.execute(
          { ...f.input, id: randomUUID(), acao: "RESTAURAR_EMAIL" },
          randomUUID(),
        ),
      ).rejects.toMatchObject({ code: "EM_ANDAMENTO" });
      f.setEmail(f.op.emailNovo);
      f.emailAuth.state.mockResolvedValue({
        email: f.op.emailNovo,
        tentativaId: f.input.id,
      });
      expect((await f.service.execute(f.input, randomUUID())).resultado).toBe(
        "CONCLUIDA",
      );
      expect(f.emailAuth.update).toHaveBeenCalledTimes(1);
    }));
  it("revalida Admin ativo mesmo com autorizador permissivo", async () =>
    fixture(async (f) => {
      const service = new ReconciliacaoService(
        f.repository,
        f.emailAuth,
        f.transferAuth,
        async () => ({ usuarioId: f.user.id }),
      );
      await expect(
        service.execute(f.input, randomUUID()),
      ).rejects.toMatchObject({ code: "NEGADO" });
      expect(f.emailAuth.email).not.toHaveBeenCalled();
    }));
  it("unicidade é conferida antes de escrever no Auth", async () =>
    fixture(async (f) => {
      await f.db.alteracaoEmailUsuario.update({
        where: { id: f.op.id },
        data: { emailNovo: f.actor.email },
      });
      await expect(
        f.service.execute(f.input, randomUUID()),
      ).rejects.toMatchObject({ code: "CONFLITO" });
      expect(f.emailAuth.update).not.toHaveBeenCalled();
    }));
  it("retoma preparação e limpeza preservando tentativas e Admin", async () =>
    fixture(async (f) => {
      const createdAt = new Date();
      const transfer = await f.db.substituicaoAdmin.create({
        data: {
          id: randomUUID(),
          adminOrigemId: f.actor.id,
          authUserId: randomUUID(),
          email: `${randomUUID()}@cifraengenharia.com.br`,
          createdAt,
          expiraEm: new Date(createdAt.getTime() + 86400000),
          requestId: randomUUID(),
          tentativasCriacao: 3,
          tentativasExclusao: 3,
        },
      });
      const input: Entrada = {
        id: randomUUID(),
        origem: "SUBSTITUICAO",
        operacaoId: transfer.id,
        acao: "RETOMAR_SUBSTITUICAO",
        versao: 1,
        confirmado: true,
      };
      expect((await f.service.execute(input, randomUUID())).resultado).toBe(
        "CONCLUIDA",
      );
      let current = await f.db.substituicaoAdmin.findUniqueOrThrow({
        where: { id: transfer.id },
      });
      expect(current).toMatchObject({
        status: "PREPARADA",
        identidadeConfirmada: true,
        tentativasCriacao: 3,
        tentativasExclusao: 3,
        sucessorId: null,
      });
      await f.db.substituicaoAdmin.update({
        where: { id: transfer.id },
        data: { status: "CANCELANDO" },
      });
      expect(
        (
          await f.service.execute(
            { ...input, id: randomUUID(), versao: current.versao },
            randomUUID(),
          )
        ).resultado,
      ).toBe("CONCLUIDA");
      current = await f.db.substituicaoAdmin.findUniqueOrThrow({
        where: { id: transfer.id },
      });
      expect(current.status).toBe("CANCELADA");
      expect(
        await f.db.usuario.findUnique({ where: { id: f.actor.id } }),
      ).toMatchObject({ status: "ATIVO" });
      expect(f.transferAuth.password).not.toHaveBeenCalled();
    }));
  it("RLS fica habilitada sem policies", async () => {
    const rows = await prismaTest.$queryRaw<
      Array<{ relrowsecurity: boolean }>
    >`SELECT relrowsecurity FROM pg_class JOIN pg_namespace n ON n.oid=relnamespace WHERE n.nspname='test' AND relname='tentativas_reconciliacao'`;
    expect(rows).toEqual([{ relrowsecurity: true }]);
    expect(
      await prismaTest.$queryRaw`SELECT policyname FROM pg_policies WHERE schemaname='test' AND tablename='tentativas_reconciliacao'`,
    ).toEqual([]);
  });
  it("respeita o mutex de e-mail de outra conexão", async () =>
    fixture(async (f) => {
      let ready!: () => void, release!: () => void;
      const started = new Promise<void>((resolve) => {
        ready = resolve;
      });
      const held = new Promise<void>((resolve) => {
        release = resolve;
      });
      const lock = prismaTest.$transaction(
        async (tx) => {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`admin.email:${f.user.id}`}, 0))`;
          ready();
          await held;
        },
        { timeout: 15000 },
      );
      await started;
      try {
        await expect(
          f.service.execute(f.input, randomUUID()),
        ).rejects.toMatchObject({ code: "EM_ANDAMENTO" });
      } finally {
        release();
        await lock;
      }
      expect(f.emailAuth.update).not.toHaveBeenCalled();
    }));
  it("escrita original sem marcador comprovado impede correção e legado não é adotado", async () =>
    fixture(async (f) => {
      await f.db.alteracaoEmailUsuario.update({
        where: { id: f.op.id },
        data: {
          authEscritaIncerta: true,
          authTentativaId: randomUUID(),
          authEmailAlvo: f.op.emailNovo,
        },
      });
      f.setEmail(f.op.emailAnterior);
      expect(
        (
          await f.service.execute(
            { ...f.input, acao: "RESTAURAR_EMAIL" },
            randomUUID(),
          )
        ).resultado,
      ).toBe("INVESTIGAR");
      expect(f.emailAuth.update).not.toHaveBeenCalled();
      expect(
        await f.db.usuario.findUnique({ where: { id: f.user.id } }),
      ).toMatchObject({ bloqueioTecnicoEmail: true });
      await f.db.alteracaoEmailUsuario.update({
        where: { id: f.op.id },
        data: { authLegadoIncerto: true },
      });
      expect(
        (
          await f.service.execute(
            { ...f.input, id: randomUUID() },
            randomUUID(),
          )
        ).resultado,
      ).toBe("INVESTIGAR");
    }));
  it("prova tardia original permite restaurar sem sobrepor escrita pendente", async () =>
    fixture(async (f) => {
      const marker = randomUUID();
      await f.db.alteracaoEmailUsuario.update({
        where: { id: f.op.id },
        data: {
          authEscritaIncerta: true,
          authTentativaId: marker,
          authEmailAlvo: f.op.emailNovo,
        },
      });
      f.emailAuth.state.mockResolvedValueOnce({
        email: f.op.emailNovo,
        tentativaId: marker,
      });
      expect(
        (
          await f.service.execute(
            { ...f.input, acao: "RESTAURAR_EMAIL" },
            randomUUID(),
          )
        ).resultado,
      ).toBe("CONCLUIDA");
      expect(
        await f.db.alteracaoEmailUsuario.findUnique({ where: { id: f.op.id } }),
      ).toMatchObject({ authEscritaIncerta: false, status: "COMPENSADA" });
    }));
  it("detecção bloqueia substituição até reconciliação comprovada", async () =>
    fixture(async (f) => {
      const now = new Date();
      const op = await f.db.substituicaoAdmin.create({
        data: {
          id: randomUUID(),
          adminOrigemId: f.actor.id,
          authUserId: randomUUID(),
          email: `${randomUUID()}@cifraengenharia.com.br`,
          createdAt: now,
          expiraEm: new Date(+now + 86400000),
          requestId: randomUUID(),
        },
      });
      await f.service.inspect("SUBSTITUICAO", op.id);
      const tx = new PrismaAdminTransferTransaction(
        f.db,
        new PendenciaService(new PrismaPendenciaRepository(f.db), async () => ({
          usuarioId: f.actor.id,
        })),
      );
      expect(await tx.reconciliationPending(op.id)).toBe(true);
      await f.service.execute(
        {
          ...f.input,
          id: randomUUID(),
          origem: "SUBSTITUICAO",
          operacaoId: op.id,
          acao: "RETOMAR_SUBSTITUICAO",
          versao: 1,
        },
        randomUUID(),
      );
      expect(await tx.reconciliationPending(op.id)).toBe(false);
    }));
  it("criação confirmada pode seguir para limpeza ao expirar após falha local", async () =>
    fixture(async (f) => {
      const now = new Date();
      const op = await f.db.substituicaoAdmin.create({
        data: {
          id: randomUUID(),
          adminOrigemId: f.actor.id,
          authUserId: randomUUID(),
          email: `${randomUUID()}@cifraengenharia.com.br`,
          createdAt: now,
          expiraEm: new Date(+now + 86400000),
          requestId: randomUUID(),
        },
      });
      const input: Entrada = {
        ...f.input,
        origem: "SUBSTITUICAO",
        operacaoId: op.id,
        acao: "RETOMAR_SUBSTITUICAO",
      };
      const create = f.db.auditoria.create.bind(f.db.auditoria);
      const spy = vi
        .spyOn(f.db.auditoria, "create")
        .mockImplementation((args) => {
          if (
            args.data.entidade === "RECONCILIACAO" &&
            args.data.acao === "RESOLUCAO"
          )
            throw new Error("FALHA_LOCAL");
          return create(args);
        });
      try {
        await expect(f.service.execute(input, randomUUID())).rejects.toThrow(
          "FALHA_LOCAL",
        );
      } finally {
        spy.mockRestore();
      }
      await f.db.substituicaoAdmin.update({
        where: { id: op.id },
        data: {
          createdAt: new Date(+now - 86401000),
          expiraEm: new Date(+now - 1000),
        },
      });
      expect((await f.service.execute(input, randomUUID())).resultado).toBe(
        "CONCLUIDA",
      );
      expect(
        await f.db.substituicaoAdmin.findUnique({ where: { id: op.id } }),
      ).toMatchObject({ status: "EXPIRADA" });
      expect(f.transferAuth.create).toHaveBeenCalledTimes(1);
      expect(f.transferAuth.delete).toHaveBeenCalledTimes(1);
    }));
});
