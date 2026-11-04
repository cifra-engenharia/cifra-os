import { randomInt, randomUUID } from "node:crypto";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { prismaTest as db } from "@/core/database/prisma-test";
import type { PrismaClient } from "@/generated/prisma/client";
import { UsuarioEmailService } from "@/modules/admin/usuarios/usuario-email.service";
import { UsuarioEmailAuthRejection } from "@/modules/admin/usuarios/usuario-email.contracts";
import { PrismaUsuarioEmailRepository } from "@/modules/admin/usuarios/usuario-email.repository";
import { ResolveSessionAccessService } from "@/modules/auth/session/session-access.service";
import { PrismaSessionAccessRepository } from "@/modules/auth/session/session-access.repository";
import { EnforceSessionPolicyService } from "@/modules/auth/session/session-policy.service";
import { PrismaSessionPolicyRepository } from "@/modules/auth/session/session-policy.repository";
import { createFuncionarioPessoaData } from "../funcionario-fixtures";

const users: string[] = [],
  employees: string[] = [],
  operationIds: string[] = [];
async function user(admin = false) {
  const employee = admin
    ? null
    : await db.funcionario.create({
        data: {
          ...createFuncionarioPessoaData(),
          cpf: randomInt(10000000000, 99999999999).toString(),
        },
      });
  if (employee) employees.push(employee.id);
  const u = await db.usuario.create({
    data: {
      email: `${randomUUID()}@cifraengenharia.com.br`,
      authUserId: randomUUID(),
      funcionarioId: employee?.id,
      tipoUsuario: admin ? "ADMIN" : "REGULAR",
      status: admin ? "INATIVO" : "ATIVO",
    },
  });
  users.push(u.id);
  return u;
}
async function fixture() {
  const actor = await user(),
    u = await user();
  const input = {
    operacaoId: randomUUID(),
    emailAnterior: u.email,
    emailNovo: `${randomUUID()}@cifraengenharia.com.br`,
    versao: 1,
    confirmado: true,
  };
  operationIds.push(input.operacaoId);
  let authEmail = u.email;
  let marker: string | null = null;
  const auth = {
    state: vi.fn(async () => ({ email: authEmail, tentativaId: marker })),
    email: vi.fn(async () => authEmail),
    update: vi.fn(async (_id: string, email: string, tentativaId?: string) => {
      marker = tentativaId ?? null;
      authEmail = email;
    }),
  };
  const repository = new PrismaUsuarioEmailRepository(db);
  const service = (client: PrismaClient = db) =>
    new UsuarioEmailService(
      new PrismaUsuarioEmailRepository(client),
      auth,
      async () => ({ usuarioId: actor.id }),
      async () => {},
    );
  return {
    actor,
    u,
    input,
    repository,
    auth,
    service,
    authEmail: () => authEmail,
    save: () => service().save(u.id, input, randomUUID()),
  };
}
function access(
  u: Awaited<ReturnType<typeof user>>,
  email = u.email,
  sessionId = randomUUID(),
) {
  const gateway = {
    getClaims: async () => ({
      sub: u.authUserId,
      email,
      session_id: sessionId,
      app_metadata: { funcionario_id: u.funcionarioId },
      iat: Math.floor(Date.now() / 1000),
    }),
    signInWithPassword: vi.fn(),
    signOutCurrent: vi.fn(),
  };
  const policy = new EnforceSessionPolicyService(
    new PrismaSessionPolicyRepository(db),
    {
      getSessionPolicy: async () => ({
        timeoutInatividadeMinutos: 240,
        duracaoMaximaHoras: 8,
      }),
    },
  );
  return {
    sessionId,
    gateway,
    resolver: new ResolveSessionAccessService(
      new PrismaSessionAccessRepository(db),
      gateway,
      policy,
    ),
  };
}
afterEach(async () => {
  const pending = await db.pendenciaAdministrativa.findMany({
    where: { alvo: { in: users }, tipo: "INCONSISTENCIA_EMAIL" },
    select: { id: true },
  });
  const pids = pending.map((p) => p.id);
  await db.auditoria.deleteMany({
    where: {
      OR: [
        { entidadeId: { in: [...users, ...pids] } },
        { usuarioId: { in: users } },
      ],
    },
  });
  await db.historicoPendenciaAdministrativa.deleteMany({
    where: { pendenciaId: { in: pids } },
  });
  await db.pendenciaAdministrativa.deleteMany({ where: { id: { in: pids } } });
  await db.alteracaoEmailUsuario.deleteMany({
    where: { usuarioId: { in: users } },
  });
  await db.sessaoAplicacao.deleteMany({ where: { usuarioId: { in: users } } });
  await db.usuario.deleteMany({ where: { id: { in: users } } });
  await db.funcionario.deleteMany({ where: { id: { in: employees } } });
  users.length = employees.length = operationIds.length = 0;
});
afterAll(() => db.$disconnect());
describe("ADM-007 no schema test", () => {
  it("sincroniza, audita uma vez, encerra todas as sessões do alvo e exige novo login", async () => {
    const f = await fixture();
    const old = access(f.u),
      another = access(f.u),
      actor = access(f.actor);
    await old.resolver.execute({ iniciarSessao: true });
    await another.resolver.execute({ iniciarSessao: true });
    await actor.resolver.execute({ iniciarSessao: true });
    const requestId = randomUUID();
    await f.service().save(f.u.id, f.input, requestId);
    await f.save();
    expect(f.authEmail()).toBe(f.input.emailNovo);
    expect(
      await db.usuario.findUniqueOrThrow({ where: { id: f.u.id } }),
    ).toMatchObject({
      email: f.input.emailNovo,
      versao: 2,
      status: "ATIVO",
      bloqueioTecnicoEmail: false,
    });
    expect(
      await db.sessaoAplicacao.count({ where: { usuarioId: f.u.id } }),
    ).toBe(0);
    expect(
      await db.sessaoAplicacao.count({ where: { usuarioId: f.actor.id } }),
    ).toBe(1);
    expect(await old.resolver.execute()).toEqual({ status: "BLOQUEADO" });
    expect(
      await access(f.u, f.input.emailNovo, old.sessionId).resolver.execute(),
    ).toEqual({ status: "BLOQUEADO" });
    expect(
      await access(f.u, f.input.emailNovo).resolver.execute({
        iniciarSessao: true,
      }),
    ).toMatchObject({ status: "AUTORIZADO" });
    const audits = await db.auditoria.findMany({
      where: { entidadeId: f.u.id, acao: "ALTERACAO_EMAIL" },
    });
    expect(audits).toHaveLength(1);
    expect(audits[0]).toMatchObject({
      usuarioId: f.actor.id,
      requestId,
      dadosAnteriores: { email: f.u.email },
      dadosNovos: {
        email: f.input.emailNovo,
        resultadoAlteracaoEmail: "CONCLUIDA",
        sessoesEncerradas: true,
      },
    });
    expect(f.auth.update).toHaveBeenCalledTimes(1);
  });
  it("rejeita duplicidade local sem tocar no Auth", async () => {
    const f = await fixture();
    const other = await user();
    f.input.emailNovo = other.email.toUpperCase();
    await expect(f.save()).rejects.toMatchObject({ code: "EMAIL_DUPLICADO" });
    expect(f.auth.update).not.toHaveBeenCalled();
    expect(
      await db.alteracaoEmailUsuario.count({ where: { usuarioId: f.u.id } }),
    ).toBe(0);
  });
  it("rejeita alvo Admin no backend", async () => {
    const f = await fixture();
    const admin = await user(true);
    await expect(
      f
        .service()
        .save(
          admin.id,
          { ...f.input, emailAnterior: admin.email },
          randomUUID(),
        ),
    ).rejects.toMatchObject({ code: "CONTA_ADMIN" });
    expect(f.auth.update).not.toHaveBeenCalled();
  });
  it("retoma operação persistida com Auth já atualizado", async () => {
    const f = await fixture();
    await f.repository.prepare({
      ...f.input,
      usuarioId: f.u.id,
      authUserId: f.u.authUserId,
      executorId: f.actor.id,
      requestId: randomUUID(),
    });
    await f.repository.attempt(f.input.operacaoId, "tentativasAuth");
    await f.auth.update(f.u.authUserId, f.input.emailNovo);
    f.auth.update.mockClear();
    const preview = await f.service().read(f.u.id);
    expect(preview.operacao).toMatchObject({
      id: f.input.operacaoId,
      emailNovo: f.input.emailNovo,
    });
    await f.save();
    expect(f.auth.update).not.toHaveBeenCalled();
    expect(
      await db.alteracaoEmailUsuario.count({ where: { usuarioId: f.u.id } }),
    ).toBe(1);
  });
  it("retry do Auth e da transação local preserva uma única auditoria", async () => {
    const f = await fixture();
    f.auth.update.mockRejectedValueOnce(
      new UsuarioEmailAuthRejection("AUTH_FALHOU"),
    );
    let failures = 0;
    const failing = db.$extends({
      query: {
        auditoria: {
          async create({ args, query }) {
            if (args.data.acao === "ALTERACAO_EMAIL" && failures++ === 0)
              throw new Error("transient database");
            return query(args);
          },
        },
      },
    });
    await f
      .service(failing as unknown as PrismaClient)
      .save(f.u.id, f.input, randomUUID());
    expect(
      await db.alteracaoEmailUsuario.findUniqueOrThrow({
        where: { id: f.input.operacaoId },
      }),
    ).toMatchObject({
      status: "CONCLUIDA",
      tentativasAuth: 2,
      tentativasBanco: 2,
    });
    expect(await db.auditoria.count({ where: { entidadeId: f.u.id } })).toBe(1);
  });
  it.each([true, false])(
    "retomada com consulta indisponível mantém bloqueio sem compensar: leituraRecuperada=%s",
    async (recovered) => {
      const f = await fixture();
      await f.repository.prepare({
        ...f.input,
        usuarioId: f.u.id,
        authUserId: f.u.authUserId,
        executorId: f.actor.id,
        requestId: randomUUID(),
      });
      await f.repository.attempt(f.input.operacaoId, "tentativasAuth");
      await f.auth.update(f.u.authUserId, f.input.emailNovo);
      f.auth.update.mockClear();
      if (recovered) {
        for (let i = 0; i < 6; i++)
          f.auth.email.mockRejectedValueOnce(new Error("provider unavailable"));
      } else {
        f.auth.email.mockRejectedValue(new Error("provider unavailable"));
      }
      const outcome = "INCONSISTENTE";
      await expect(f.save()).rejects.toMatchObject({ code: outcome });
      expect(f.auth.update).not.toHaveBeenCalled();
      expect(f.authEmail()).toBe(f.input.emailNovo);
      expect(
        await db.usuario.findUniqueOrThrow({ where: { id: f.u.id } }),
      ).toMatchObject({
        email: f.u.email,
        status: "ATIVO",
        versao: 1,
        bloqueioTecnicoEmail: true,
      });
      expect(
        await db.alteracaoEmailUsuario.findUniqueOrThrow({
          where: { id: f.input.operacaoId },
        }),
      ).toMatchObject({
        status: outcome,
        tentativasAuth: 1,
        tentativasBanco: 0,
        tentativasCompensacao: 0,
      });
      await expect(f.save()).rejects.toMatchObject({ code: outcome });
      expect(f.auth.update).not.toHaveBeenCalled();
      expect(
        await db.auditoria.count({
          where: { entidadeId: f.u.id, acao: "ALTERACAO_EMAIL" },
        }),
      ).toBe(1);
      expect(
        await db.pendenciaAdministrativa.count({
          where: {
            alvo: f.u.id,
            tipo: "INCONSISTENCIA_EMAIL",
            prioridade: "CRITICA",
          },
        }),
      ).toBe(1);
      expect(
        await db.historicoPendenciaAdministrativa.count({
          where: { eventoId: f.input.operacaoId },
        }),
      ).toBe(1);
      if (!recovered) {
        expect(
          await access(f.u).resolver.execute({ iniciarSessao: true }),
        ).toEqual({ status: "BLOQUEADO" });
        await expect(
          f
            .service()
            .save(
              f.u.id,
              { ...f.input, operacaoId: randomUUID() },
              randomUUID(),
            ),
        ).rejects.toMatchObject({ code: "BLOQUEADO" });
      }
    },
  );
  it("falha no Auth deixa cadastro e sessões intactos", async () => {
    const f = await fixture();
    await access(f.u).resolver.execute({ iniciarSessao: true });
    f.auth.update.mockRejectedValue(
      new UsuarioEmailAuthRejection("AUTH_FALHOU"),
    );
    await expect(f.save()).rejects.toMatchObject({ code: "AUTH_FALHOU" });
    expect(
      await db.usuario.findUniqueOrThrow({ where: { id: f.u.id } }),
    ).toMatchObject({
      email: f.u.email,
      versao: 1,
      bloqueioTecnicoEmail: false,
    });
    expect(
      await db.sessaoAplicacao.count({ where: { usuarioId: f.u.id } }),
    ).toBe(1);
    expect(
      await db.alteracaoEmailUsuario.findUniqueOrThrow({
        where: { id: f.input.operacaoId },
      }),
    ).toMatchObject({ status: "FALHA_AUTH", tentativasAuth: 3 });
  });
  it.each([false, true])(
    "falha local compensa ou mantém pendência crítica: falhaCompensacao=%s",
    async (failure) => {
      const f = await fixture();
      const old = access(f.u);
      await old.resolver.execute({ iniciarSessao: true });
      const update = f.auth.update.getMockImplementation()!;
      f.auth.update.mockImplementation(async (id, email, tentativaId) => {
        if (failure && email === f.u.email)
          throw new Error("private provider token");
        return update(id, email, tentativaId);
      });
      const failing = db.$extends({
        query: {
          auditoria: {
            async create({ args, query }) {
              if (
                args.data.acao === "ALTERACAO_EMAIL" &&
                (args.data.dadosNovos as { resultadoAlteracaoEmail?: string })
                  ?.resultadoAlteracaoEmail === "CONCLUIDA"
              )
                throw new Error("database unavailable");
              return query(args);
            },
          },
        },
      });
      await expect(
        f
          .service(failing as unknown as PrismaClient)
          .save(f.u.id, f.input, randomUUID()),
      ).rejects.toMatchObject({
        code: failure ? "INCONSISTENTE" : "COMPENSADA",
      });
      const outcome = failure ? "INCONSISTENTE" : "COMPENSADA";
      expect(
        await db.usuario.findUniqueOrThrow({ where: { id: f.u.id } }),
      ).toMatchObject({
        email: f.u.email,
        status: "ATIVO",
        versao: 1,
        bloqueioTecnicoEmail: failure,
      });
      const op = await db.alteracaoEmailUsuario.findUniqueOrThrow({
        where: { id: f.input.operacaoId },
      });
      expect(op).toMatchObject({
        status: outcome,
        tentativasBanco: 3,
        emailAnterior: f.u.email,
        emailNovo: f.input.emailNovo,
      });
      await expect(f.save()).rejects.toMatchObject({ code: outcome });
      const pending = await db.pendenciaAdministrativa.findMany({
        where: { alvo: f.u.id },
      });
      expect(pending).toHaveLength(failure ? 1 : 0);
      if (failure) {
        expect(pending[0]).toMatchObject({
          prioridade: "CRITICA",
          contadorRecorrencia: 1,
        });
        expect(
          await db.historicoPendenciaAdministrativa.count({
            where: { eventoId: op.id },
          }),
        ).toBe(1);
        expect(await old.resolver.execute()).toEqual({ status: "BLOQUEADO" });
        expect(
          await access(f.u, f.input.emailNovo).resolver.execute({
            iniciarSessao: true,
          }),
        ).toEqual({ status: "BLOQUEADO" });
        await expect(
          f
            .service()
            .save(
              f.u.id,
              { ...f.input, operacaoId: randomUUID() },
              randomUUID(),
            ),
        ).rejects.toMatchObject({ code: "BLOQUEADO" });
      } else {
        expect(f.authEmail()).toBe(f.u.email);
        expect(await old.resolver.execute()).toMatchObject({
          status: "AUTORIZADO",
        });
      }
      expect(
        JSON.stringify(
          await db.auditoria.findMany({ where: { entidadeId: f.u.id } }),
        ),
      ).not.toMatch(/private provider|database unavailable/);
    },
  );
  it("concorrência rejeita segunda execução enquanto a primeira altera Auth", async () => {
    const f = await fixture();
    let release!: () => void, started!: () => void;
    const hold = new Promise<void>((resolve) => {
      release = resolve;
    });
    const ready = new Promise<void>((resolve) => {
      started = resolve;
    });
    const update = f.auth.update.getMockImplementation()!;
    f.auth.update.mockImplementation(async (id, email, tentativaId) => {
      started();
      await hold;
      return update(id, email, tentativaId);
    });
    const first = f.save();
    await ready;
    try {
      await expect(f.save()).rejects.toMatchObject({ code: "EM_ANDAMENTO" });
    } finally {
      release();
    }
    await first;
    await f.save();
    expect(f.auth.update).toHaveBeenCalledTimes(1);
  });
  it("migration habilita RLS sem policies e restringe operações abertas", async () => {
    const [{ schema }] = await db.$queryRaw<
      Array<{ schema: string }>
    >`SELECT current_schema() AS schema`;
    expect(schema).toBe("test");
    const [row] = await db.$queryRaw<
      Array<{ relrowsecurity: boolean }>
    >`SELECT relrowsecurity FROM pg_class WHERE oid = 'test.alteracoes_email_usuarios'::regclass`;
    expect(row.relrowsecurity).toBe(true);
    const [{ count }] = await db.$queryRaw<
      Array<{ count: bigint }>
    >`SELECT count(*) FROM pg_policies WHERE schemaname = 'test' AND tablename = 'alteracoes_email_usuarios'`;
    expect(count).toBe(BigInt(0));
  });
  it("sessão validada contra o endereço anterior não pode ser recriada depois da troca", async () => {
    const f = await fixture();
    await f.save();
    const repository = new PrismaSessionPolicyRepository(db);
    await expect(
      repository.create(
        {
          sessionId: randomUUID(),
          usuarioId: f.u.id,
          iniciadaEm: new Date(),
          ultimaAtividadeEm: new Date(),
          timeoutInatividadeMinutos: 240,
          duracaoMaximaHoras: 8,
        },
        f.u.email,
      ),
    ).rejects.toThrow("Sessão inválida.");
    expect(
      await db.sessaoAplicacao.count({ where: { usuarioId: f.u.id } }),
    ).toBe(0);
  });
});
