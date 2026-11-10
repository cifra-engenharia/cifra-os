import { randomInt, randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";
import { prismaTest } from "@/core/database/prisma-test";
import { PrismaAdminTransferRepository } from "@/modules/admin/substituicao-admin/substituicao-admin.repository";
import { AdminTransferService } from "@/modules/admin/substituicao-admin/substituicao-admin.service";
import { TemporaryPasswordHmac } from "@/modules/auth/senha-temporaria/credential";
import { ResolveSessionAccessService } from "@/modules/auth/session/session-access.service";
import { PrismaSessionAccessRepository } from "@/modules/auth/session/session-access.repository";
import { PrismaSessionPolicyRepository } from "@/modules/auth/session/session-policy.repository";
import { EnforceSessionPolicyService } from "@/modules/auth/session/session-policy.service";
import { AuthorizationService } from "@/modules/auth/authorization/authorization.service";
import type {
  AdminTransfer,
  AdminTransferAuthGateway,
} from "@/modules/admin/substituicao-admin/substituicao-admin.contracts";
import type { PrismaClient } from "@/generated/prisma/client";
import { withIsolatedAdminFixture as withAdminTransferFixture } from "../admin-transfer-fixture";
import { createFuncionarioPessoaData } from "../funcionario-fixtures";

afterAll(() => prismaTest.$disconnect());
async function fixture(db: PrismaClient) {
  const actor = await db.usuario.create({
    data: {
      id: randomUUID(),
      authUserId: randomUUID(),
      email: `admin-${randomUUID()}@cifraengenharia.com.br`,
      tipoUsuario: "ADMIN",
      status: "ATIVO",
    },
  });
  let now = new Date();
  const identities = new Map<
    string,
    {
      id: string;
      email: string;
      operacaoId: string;
      senhaTentativaId: string | null;
    }
  >();
  const auth = {
    identity: vi.fn(async (id: string) => identities.get(id) ?? null),
    create: vi.fn(
      async (op: Pick<AdminTransfer, "id" | "authUserId" | "email">) => {
        identities.set(op.authUserId, {
          id: op.authUserId,
          email: op.email,
          operacaoId: op.id,
          senhaTentativaId: null,
        });
      },
    ),
    password: vi.fn(
      async (
        id: string,
        _password: string,
        context: { operacaoId: string; tentativaId: string },
      ) => {
        identities.set(id, {
          ...identities.get(id)!,
          senhaTentativaId: context.tentativaId,
        });
      },
    ),
    delete: vi.fn(async (id: string) => {
      identities.delete(id);
    }),
  } satisfies AdminTransferAuthGateway;
  const policy = {
    getTemporaryPasswordPolicy: async () => ({
      validadeMinutos: 30,
      tentativasMaximas: 3,
    }),
    getSessionPolicy: async () => ({
      timeoutInatividadeMinutos: 240,
      duracaoMaximaHoras: 8,
    }),
    validatePassword: async () => {},
  };
  const repository = new PrismaAdminTransferRepository(db);
  const service = new AdminTransferService(
    repository,
    auth,
    policy,
    async () => ({ usuarioId: actor.id }),
    new TemporaryPasswordHmac(() => Buffer.alloc(32, 41)),
    () => now,
    async () => {},
  );
  const email = `sucessor-${randomUUID()}@cifraengenharia.com.br`;
  const start = () =>
    service.start({ operacaoId: randomUUID(), email, confirmacaoEmail: email });
  async function candidate(password: string) {
    const identity = await service.consume({
      email,
      password,
      ip: "127.0.0.1",
    });
    const claims = {
      sub: identity.authUserId,
      email,
      session_id: randomUUID(),
      iat: Math.floor(now.getTime() / 1000),
    };
    await service.bindSession(identity, claims);
    return claims;
  }
  return {
    actor,
    auth,
    policy,
    service,
    repository,
    email,
    start,
    candidate,
    time: (value: Date) => {
      now = value;
    },
  };
}

describe("substituição do Admin no PostgreSQL local com Auth simulado", () => {
  it("migra com RLS sem policies, unicidade da candidatura e proteção diferida do último Admin", () =>
    withAdminTransferFixture(async (db) => {
      const s = await fixture(db);
      const tables = await db.$queryRaw<
        Array<{ relname: string; relrowsecurity: boolean }>
      >`SELECT relname,relrowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='test' AND c.relname IN ('substituicoes_admin','sessoes_candidatura_admin')`;
      expect(tables).toHaveLength(2);
      expect(tables.every((t) => t.relrowsecurity)).toBe(true);
      const policies = await db.$queryRaw<
        Array<{ count: bigint }>
      >`SELECT count(*) FROM pg_policies WHERE schemaname='test' AND tablename IN ('substituicoes_admin','sessoes_candidatura_admin')`;
      expect(policies[0].count).toBe(BigInt(0));
      await expect(
        db.$transaction((tx) =>
          tx.usuario.update({
            where: { id: s.actor.id },
            data: { status: "INATIVO" },
          }),
        ),
      ).rejects.toThrow();
      await expect(
        db.$transaction((tx) =>
          tx.usuario.delete({ where: { id: s.actor.id } }),
        ),
      ).rejects.toThrow();
      await expect(
        db.$transaction((tx) =>
          tx.usuario.create({
            data: {
              authUserId: randomUUID(),
              email: `segundo-${randomUUID()}@cifraengenharia.com.br`,
              tipoUsuario: "ADMIN",
              status: "ATIVO",
            },
          }),
        ),
      ).rejects.toThrow();
      expect(
        await db.usuario.count({
          where: { tipoUsuario: "ADMIN", status: "ATIVO" },
        }),
      ).toBe(1);
    }));
  it("protege a tabela de origem mesmo com search_path divergente", () =>
    withAdminTransferFixture(async (db) => {
      const s = await fixture(db);
      await expect(
        db.$transaction(async (tx) => {
          await tx.$executeRawUnsafe(
            "CREATE TEMP TABLE usuarios (tipo_usuario text, status text) ON COMMIT DROP",
          );
          await tx.$executeRawUnsafe(
            "INSERT INTO pg_temp.usuarios VALUES ('ADMIN','ATIVO')",
          );
          await tx.$executeRawUnsafe("SET LOCAL search_path=pg_temp,test");
          await tx.usuario.update({
            where: { id: s.actor.id },
            data: { status: "INATIVO" },
          });
        }),
      ).rejects.toThrow();
      expect(
        await db.usuario.findUnique({ where: { id: s.actor.id } }),
      ).toMatchObject({ status: "ATIVO" });
    }));
  it("completa a troca, preserva histórico, audita e exige novo login do sucessor", () =>
    withAdminTransferFixture(async (db) => {
      const s = await fixture(db);
      const funcionario = await db.funcionario.create({
        data: {
          ...createFuncionarioPessoaData(),
          cpf: randomInt(10_000_000_000, 99_999_999_999).toString(),
        },
      });
      const regular = await db.usuario.create({
        data: {
          authUserId: randomUUID(),
          email: `regular-${randomUUID()}@cifraengenharia.com.br`,
          funcionarioId: funcionario.id,
          tipoUsuario: "REGULAR",
          status: "ATIVO",
        },
      });
      const perfil = await db.perfil.create({
        data: { nome: `Perfil preservado ${randomUUID()}` },
      });
      await db.usuarioPerfil.create({
        data: { usuarioId: regular.id, perfilId: perfil.id },
      });
      const beforeRegular = await db.usuario.findUniqueOrThrow({
        where: { id: regular.id },
        include: { perfis: true },
      });
      const oldSession = randomUUID();
      await db.sessaoAplicacao.create({
        data: {
          sessionId: oldSession,
          usuarioId: s.actor.id,
          iniciadaEm: new Date(),
          ultimaAtividadeEm: new Date(),
          timeoutInatividadeMinutos: 240,
          duracaoMaximaHoras: 8,
        },
      });
      const issued = await s.start();
      const claims = await s.candidate(issued.password!);
      expect(
        await db.usuario.count({ where: { authUserId: claims.sub } }),
      ).toBe(0);
      const auth = {
        getClaims: vi.fn(async () => claims),
        signOutCurrent: vi.fn(async () => {}),
        signInWithPassword: vi.fn(),
      };
      const loader = new ResolveSessionAccessService(
        new PrismaSessionAccessRepository(db),
        auth,
        new EnforceSessionPolicyService(
          new PrismaSessionPolicyRepository(db),
          s.policy,
        ),
        s.service,
      );
      expect((await loader.execute()).status).toBe("CANDIDATURA_ADMIN");
      const authorization = new AuthorizationService(loader, {
        findEffectivePermissionCodes: async () => ["*"],
      });
      await expect(authorization.requireAdmin()).rejects.toThrow();
      await expect(
        authorization.requirePermission("admin.usuarios.visualizar"),
      ).rejects.toThrow();
      const current = (await s.service.current())!;
      const input = {
        operacaoId: current.id,
        versao: current.versao,
        password: "Definitiva!321",
        confirmation: "Definitiva!321",
        assumir: true,
      };
      const result = await s.service.confirm(input, claims);
      expect(result.status).toBe("CONCLUIDA");
      expect(
        await db.usuario.findUnique({ where: { id: s.actor.id } }),
      ).toMatchObject({
        tipoUsuario: "ADMIN",
        status: "INATIVO",
        funcionarioId: null,
      });
      const successor = await db.usuario.findUniqueOrThrow({
        where: { id: result.sucessorId! },
        include: { perfis: true },
      });
      expect(successor).toMatchObject({
        tipoUsuario: "ADMIN",
        status: "ATIVO",
        funcionarioId: null,
        perfis: [],
      });
      expect(
        await db.usuario.findUniqueOrThrow({
          where: { id: regular.id },
          include: { perfis: true },
        }),
      ).toEqual(beforeRegular);
      expect(
        await db.sessaoAplicacao.count({ where: { usuarioId: s.actor.id } }),
      ).toBe(0);
      expect(await db.sessaoCandidaturaAdmin.count()).toBe(0);
      expect((await loader.execute()).status).toBe("BLOQUEADO");
      const newClaims = {
        ...claims,
        session_id: randomUUID(),
        iat: Math.floor(Date.now() / 1000),
      };
      auth.getClaims.mockResolvedValue(newClaims);
      expect(
        (
          await loader.execute({
            iniciarSessao: true,
            claimsVerificadas: newClaims,
          })
        ).status,
      ).toBe("AUTORIZADO");
      const audit = await db.auditoria.findFirstOrThrow({
        where: { entidadeId: current.id, acao: "SUBSTITUICAO_ADMIN" },
      });
      expect(audit.criticidade).toBe("ALTA");
      expect(JSON.stringify(audit)).not.toContain(issued.password!);
      expect(JSON.stringify(audit)).not.toContain(input.password);
      const replay = await s.service.confirm(input, claims);
      expect(replay.sucessorId).toBe(result.sucessorId);
      expect(
        await db.usuario.count({
          where: { tipoUsuario: "ADMIN", status: "ATIVO" },
        }),
      ).toBe(1);
    }));
  it("resposta Auth perdida não duplica identidade; cancelar e expirar revogam candidatura", () =>
    withAdminTransferFixture(async (db) => {
      const s = await fixture(db);
      const create = s.auth.create.getMockImplementation()!;
      s.auth.create.mockImplementationOnce(async (op) => {
        await create(op);
        throw Error("resposta perdida");
      });
      const issued = await s.start();
      expect(s.auth.create).toHaveBeenCalledTimes(1);
      const claims = await s.candidate(issued.password!);
      await s.service.adminAction({
        id: issued.operation.id,
        versao: issued.operation.versao,
        acao: "CANCELAR",
      });
      expect(await s.service.resolve(claims)).toBeNull();
      expect((await s.service.current())!.status).toBe("CANCELADA");
      s.time(new Date(issued.operation.createdAt.getTime() + 1000));
      const second = await s.start();
      s.time(new Date(second.operation.expiraEm));
      await expect(
        s.service.consume({
          email: s.email,
          password: second.password!,
          ip: "127.0.0.1",
        }),
      ).rejects.toThrow();
      const op = (await s.service.current())!;
      expect(op).toMatchObject({ status: "EXPIRANDO", senhaHmac: null });
      await s.service.adminAction({
        id: op.id,
        versao: op.versao,
        acao: "RETOMAR",
      });
      expect((await s.service.current())!.status).toBe("EXPIRADA");
      expect(
        await db.usuario.findUnique({ where: { id: s.actor.id } }),
      ).toMatchObject({ status: "ATIVO" });
    }));
  it("falha de exclusão cria uma pendência crítica idempotente e impede nova candidatura", () =>
    withAdminTransferFixture(async (db) => {
      const s = await fixture(db);
      const first = await s.start();
      s.auth.delete.mockRejectedValue(Error("Auth"));
      await s.service.adminAction({
        id: first.operation.id,
        versao: first.operation.versao,
        acao: "CANCELAR",
      });
      let op = (await s.service.current())!;
      expect(op).toMatchObject({
        status: "CANCELANDO",
        inconsistente: true,
        tentativasExclusao: 3,
      });
      await s.service.adminAction({
        id: op.id,
        versao: op.versao,
        acao: "RETOMAR",
      });
      op = (await s.service.current())!;
      const pending = await db.pendenciaAdministrativa.findMany({
        where: { alvo: op.id },
      });
      expect(pending).toHaveLength(1);
      expect(pending[0]).toMatchObject({
        prioridade: "CRITICA",
        contadorRecorrencia: 1,
      });
      expect(
        await db.historicoPendenciaAdministrativa.count({
          where: { pendenciaId: pending[0].id },
        }),
      ).toBe(1);
      expect(s.auth.delete).toHaveBeenCalledTimes(3);
      await expect(s.start()).rejects.toThrow();
    }));
  it("auditoria indisponível desfaz a promoção inteira e permite retomada", () =>
    withAdminTransferFixture(async (db) => {
      const s = await fixture(db);
      const issued = await s.start();
      const claims = await s.candidate(issued.password!);
      // Simulate a database audit failure only in the promotion's transaction.
      const write = s.repository.transaction.bind(s.repository);
      let failAudit = true;
      vi.spyOn(s.repository, "transaction").mockImplementation((work) =>
        write((tx) =>
          work(
            new Proxy(tx, {
              get(target, key) {
                if (key === "audit")
                  return async (...args: Parameters<typeof tx.audit>) => {
                    if (args[1] === "SUBSTITUICAO_ADMIN" && failAudit)
                      throw Error("auditoria indisponível");
                    return target.audit(...args);
                  };
                const value = Reflect.get(target, key);
                return typeof value === "function" ? value.bind(target) : value;
              },
            }),
          ),
        ),
      );
      let op = (await s.service.current())!;
      const input = {
        operacaoId: op.id,
        versao: op.versao,
        password: "Definitiva!321",
        confirmation: "Definitiva!321",
        assumir: true,
      };
      await expect(s.service.confirm(input, claims)).rejects.toThrow();
      expect(
        await db.usuario.findUnique({ where: { id: s.actor.id } }),
      ).toMatchObject({ status: "ATIVO" });
      expect(
        await db.usuario.count({ where: { authUserId: claims.sub } }),
      ).toBe(0);
      expect(
        await db.sessaoCandidaturaAdmin.count({ where: { operacaoId: op.id } }),
      ).toBe(1);
      failAudit = false;
      op = (await s.service.current())!;
      await s.service.confirm(
        {
          ...input,
          versao: op.versao,
          password: "OutraDefinitiva!321",
          confirmation: "OutraDefinitiva!321",
        },
        claims,
      );
      expect(s.auth.password).toHaveBeenCalledTimes(2);
      expect(s.auth.password).toHaveBeenLastCalledWith(
        op.authUserId,
        "OutraDefinitiva!321",
        expect.objectContaining({ operacaoId: op.id }),
      );
      expect(
        await db.usuario.count({
          where: { tipoUsuario: "ADMIN", status: "ATIVO" },
        }),
      ).toBe(1);
    }));
  it("reserva de execução serializa confirmação, cancelamento e reemissão concorrentes", () =>
    withAdminTransferFixture(async (db) => {
      const s = await fixture(db);
      const issued = await s.start();
      const claims = await s.candidate(issued.password!);
      const op = (await s.service.current())!;
      let release!: () => void;
      let entered!: () => void;
      const started = new Promise<void>((resolve) => {
        entered = resolve;
      });
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      s.auth.password.mockImplementationOnce(async () => {
        entered();
        await gate;
      });
      const confirmation = s.service.confirm(
        {
          operacaoId: op.id,
          versao: op.versao,
          password: "Definitiva!321",
          confirmation: "Definitiva!321",
          assumir: true,
        },
        claims,
      );
      await started;
      try {
        const current = (await s.service.current())!;
        for (const acao of ["CANCELAR", "REEMITIR"] as const)
          await expect(
            s.service.adminAction({ id: op.id, versao: current.versao, acao }),
          ).rejects.toMatchObject({ code: "EM_ANDAMENTO" });
        await expect(
          s.service.confirm(
            {
              operacaoId: op.id,
              versao: op.versao,
              password: "Definitiva!321",
              confirmation: "Definitiva!321",
              assumir: true,
            },
            claims,
          ),
        ).rejects.toThrow();
      } finally {
        release();
      }
      await confirmation;
      expect(
        await db.usuario.count({
          where: { tipoUsuario: "ADMIN", status: "ATIVO" },
        }),
      ).toBe(1);
    }));
});
