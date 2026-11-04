import { randomInt, randomUUID } from "node:crypto";
import { Client } from "pg";
import { localDatabaseUrl } from "@/core/database/environment";
import { afterAll, describe, expect, it, vi } from "vitest";
import type { PrismaClient, Usuario } from "@/generated/prisma/client";
import { prismaTest } from "@/core/database/prisma-test";
import { withAdminTransferFixture } from "../admin-transfer-fixture";
import { createFuncionarioPessoaData } from "../funcionario-fixtures";
import {
  UsuarioSenhaService,
  USUARIO_SENHA_PERMISSION,
} from "@/modules/admin/usuarios/usuario-senha.service";
import { PrismaUsuarioSenhaRepository } from "@/modules/admin/usuarios/usuario-senha.repository";
import { TemporaryPasswordService } from "@/modules/auth/senha-temporaria/temporary-password.service";
import { PrismaTemporaryPasswordRepository } from "@/modules/auth/senha-temporaria/temporary-password.repository";
import { TemporaryPasswordHmac } from "@/modules/auth/senha-temporaria/credential";
import { AuthorizationService } from "@/modules/auth/authorization/authorization.service";
import { PrismaAuthorizationRepository } from "@/modules/auth/authorization/authorization.repository";
import { PrismaUsuarioRepository } from "@/modules/admin/usuarios/usuarios.repository";
import { presentUsuarioDetail } from "@/modules/admin/usuarios/usuarios.presentation";
import { EnforceSessionPolicyService } from "@/modules/auth/session/session-policy.service";
import { PrismaSessionPolicyRepository } from "@/modules/auth/session/session-policy.repository";

afterAll(() => prismaTest.$disconnect());
async function fixture(db: PrismaClient) {
  const profile = await db.perfil.create({
    data: { nome: `dan40-${randomUUID()}` },
  });
  const permission = await db.permissao.findUniqueOrThrow({
    where: { codigo: USUARIO_SENHA_PERMISSION },
  });
  await db.perfilPermissao.create({
    data: { perfilId: profile.id, permissaoId: permission.id },
  });
  const people: Array<{ id: string }> = [];
  const users: Usuario[] = [];
  for (let n = 0; n < 2; n++) {
    const person = await db.funcionario.create({
      data: {
        ...createFuncionarioPessoaData(),
        cpf: String(randomInt(10_000_000_000, 99_999_999_999)),
      },
    });
    people.push(person);
    users.push(
      await db.usuario.create({
        data: {
          authUserId: randomUUID(),
          email: `${randomUUID()}@cifraengenharia.com.br`,
          funcionarioId: person.id,
          status: "ATIVO",
          perfis: { create: { perfilId: profile.id } },
        },
      }),
    );
  }
  const [actor, target] = users;
  const authorization = new AuthorizationService(
    {
      execute: async () => ({
        status: "AUTORIZADO",
        usuarioId: actor.id,
        tipoUsuario: actor.tipoUsuario,
        identificacao: "Fixture DAN-40",
      }),
    },
    new PrismaAuthorizationRepository(db),
  );
  const policy = {
    getTemporaryPasswordPolicy: async () => ({
      validadeMinutos: 30,
      tentativasMaximas: 3,
    }),
    getSessionPolicy: async () => ({
      timeoutInatividadeMinutos: 240,
      duracaoMaximaHoras: 8,
    }),
  };
  const passwordRepository = new PrismaTemporaryPasswordRepository(db);
  const passwords = new TemporaryPasswordService(
    passwordRepository,
    policy,
    new TemporaryPasswordHmac(() => Buffer.alloc(32, 40)),
  );
  const repository = new PrismaUsuarioSenhaRepository(db);
  const service = new UsuarioSenhaService(repository, passwords, (code) =>
    authorization.requirePermission(code),
  );
  const sessionId = randomUUID();
  async function session() {
    await db.sessaoAplicacao.create({
      data: {
        sessionId,
        usuarioId: target.id,
        iniciadaEm: new Date(),
        ultimaAtividadeEm: new Date(),
        timeoutInatividadeMinutos: 240,
        duracaoMaximaHoras: 8,
      },
    });
  }
  await session();
  return {
    actor,
    target,
    profile,
    service,
    passwords,
    passwordRepository,
    repository,
    sessionId,
    session,
    policy,
    async cleanup() {
      const ids = users.map((user) => user.id);
      await db.$transaction(async (tx) => {
        await tx.auditoria.deleteMany({
          where: {
            OR: [{ usuarioId: { in: ids } }, { entidadeId: { in: ids } }],
          },
        });
        await tx.redefinicaoSenha.deleteMany({
          where: { usuarioAlvoId: { in: ids } },
        });
        await tx.sessaoAplicacao.deleteMany({
          where: { usuarioId: { in: ids } },
        });
        await tx.usuarioPerfil.deleteMany({
          where: { usuarioId: { in: ids } },
        });
        await tx.usuario.deleteMany({ where: { id: { in: ids } } });
        await tx.funcionario.deleteMany({
          where: { id: { in: people.map((person) => person.id) } },
        });
        await tx.perfilPermissao.deleteMany({
          where: { perfilId: profile.id },
        });
        await tx.perfil.delete({ where: { id: profile.id } });
      });
    },
  };
}
describe("DAN-40 / persistência local test", () => {
  it("mantém mutex, credencial e bloqueio de registro na mesma transação real", async () => {
    const f = await fixture(prismaTest);
    const probe = new Client({
      connectionString: localDatabaseUrl(process.env.TEST_DATABASE_URL, "test"),
      options: "-c search_path=test",
      statement_timeout: 5000,
    });
    await probe.connect();
    try {
      await probe.query("BEGIN");
      await f.repository.transaction(async (tx) => {
        await tx.target(f.target.id);
        expect(
          (
            await probe.query(
              "SELECT pg_try_advisory_xact_lock(hashtextextended('admin.transfer',0)) AS locked",
            )
          ).rows[0].locked,
        ).toBe(false);
        expect(
          (
            await probe.query(
              "SELECT pg_try_advisory_xact_lock(hashtextextended($1,0)) AS locked",
              [`temporary-password:user:${f.target.id}`],
            )
          ).rows[0].locked,
        ).toBe(false);
        await expect(
          probe.query(
            "SELECT id FROM usuarios WHERE id=$1::uuid FOR UPDATE NOWAIT",
            [f.target.id],
          ),
        ).rejects.toMatchObject({ code: "55P03" });
      });
    } finally {
      await probe.query("ROLLBACK");
      await probe.end();
      await f.cleanup();
    }
  });
  it("emite, invalida anterior, revoga sessões e audita motivo só na emissão, sem segredo", () =>
    withAdminTransferFixture(async (db) => {
      const f = await fixture(db);
      const first = await f.service.issue(
        f.target.id,
        { confirmado: true },
        randomUUID(),
      );
      await f.session();
      const requestId = randomUUID();
      const second = await f.service.issue(
        f.target.id,
        { confirmado: true, motivo: "Pedido presencial" },
        requestId,
      );
      expect(second.password).not.toBe(first.password);
      const records = await db.redefinicaoSenha.findMany({
        where: { usuarioAlvoId: f.target.id },
      });
      expect(records.filter((x) => x.status === "ATIVA")).toHaveLength(1);
      expect(
        records.find((x) => x.status === "INVALIDADA")?.senhaHmac,
      ).toBeNull();
      expect(
        await db.sessaoAplicacao.count({ where: { usuarioId: f.target.id } }),
      ).toBe(0);
      expect(
        await db.usuario.findUnique({ where: { id: f.target.id } }),
      ).toMatchObject({
        status: "ATIVO",
        tipoUsuario: "REGULAR",
        trocaSenhaObrigatoria: true,
        funcionarioId: f.target.funcionarioId,
      });
      const audits = await db.auditoria.findMany({ where: { requestId } });
      expect(audits).toHaveLength(2);
      const emission = audits.find((x) => x.acao === "EMISSAO")!;
      expect(emission).toMatchObject({
        usuarioId: f.actor.id,
        criticidade: "ALTA",
        createdAt: expect.any(Date),
        dadosNovos: {
          usuarioAlvoId: f.target.id,
          status: "ATIVA",
          motivo: "Pedido presencial",
          expiraEm: second.expiresAt.toISOString(),
        },
      });
      expect(
        JSON.stringify(audits.find((x) => x.acao === "INVALIDACAO")),
      ).not.toContain("Pedido presencial");
      const detail = presentUsuarioDetail(
        (await new PrismaUsuarioRepository(db).findDetail(f.target.id))!,
      );
      for (const secret of [
        first.password,
        second.password,
        records.find((x) => x.status === "ATIVA")!.senhaHmac!,
      ])
        expect(JSON.stringify({ audits, detail })).not.toContain(secret);
      const sessionPolicy = new EnforceSessionPolicyService(
        new PrismaSessionPolicyRepository(db),
        f.policy,
      );
      await expect(
        sessionPolicy.execute({
          usuarioId: f.target.id,
          iniciarSessao: false,
          claims: {
            sub: f.target.authUserId,
            email: f.target.email,
            session_id: f.sessionId,
            iat: Math.floor(Date.now() / 1000),
          },
        }),
      ).rejects.toThrow();
      await expect(
        f.passwords.consume({
          email: f.target.email,
          password: first.password,
          ip: "127.0.0.1",
        }),
      ).rejects.toThrow();
      expect(
        await f.passwords.consume({
          email: f.target.email,
          password: second.password,
          ip: "127.0.0.1",
        }),
      ).toMatchObject({ userId: f.target.id });
      await expect(
        f.passwords.consume({
          email: f.target.email,
          password: second.password,
          ip: "127.0.0.1",
        }),
      ).rejects.toThrow();
    }));
  it("Admin autorizado emite para regular sem liberar AGUARDANDO_ACESSO", () =>
    withAdminTransferFixture(async (db) => {
      const f = await fixture(db);
      await db.usuario.updateMany({
        where: { tipoUsuario: "ADMIN", status: "ATIVO" },
        data: { status: "INATIVO" },
      });
      const admin = await db.usuario.create({
        data: {
          authUserId: randomUUID(),
          email: `${randomUUID()}@cifraengenharia.com.br`,
          tipoUsuario: "ADMIN",
          status: "ATIVO",
        },
      });
      await db.usuario.update({
        where: { id: f.target.id },
        data: { status: "AGUARDANDO_ACESSO" },
      });
      const service = new UsuarioSenhaService(
        f.repository,
        f.passwords,
        async () => ({ usuarioId: admin.id, tipoUsuario: "ADMIN" }),
      );
      await service.issue(f.target.id, { confirmado: true }, randomUUID());
      expect(
        await db.usuario.findUnique({ where: { id: f.target.id } }),
      ).toMatchObject({
        status: "AGUARDANDO_ACESSO",
        trocaSenhaObrigatoria: true,
      });
      await expect(
        f.service.issue(admin.id, { confirmado: true }, randomUUID()),
      ).rejects.toThrow();
    }));
  it("nega autorização revogada mesmo quando a sessão carregada estava autorizada", () =>
    withAdminTransferFixture(async (db) => {
      const f = await fixture(db);
      await db.perfil.update({
        where: { id: f.profile.id },
        data: { ativo: false },
      });
      const stale = new UsuarioSenhaService(
        f.repository,
        f.passwords,
        async () => ({ usuarioId: f.actor.id, tipoUsuario: "REGULAR" }),
      );
      await expect(
        stale.issue(f.target.id, { confirmado: true }, randomUUID()),
      ).rejects.toThrow();
      expect(
        await db.redefinicaoSenha.count({
          where: { usuarioAlvoId: f.target.id },
        }),
      ).toBe(0);
    }));
  it.each(["INATIVO", "BLOQUEADO", "INEXISTENTE", "PROPRIO"])(
    "rejeita alvo %s sem mutação",
    (condition) =>
      withAdminTransferFixture(async (db) => {
        const f = await fixture(db);
        if (condition === "INATIVO")
          await db.usuario.update({
            where: { id: f.target.id },
            data: { status: "INATIVO" },
          });
        if (condition === "BLOQUEADO")
          await db.usuario.update({
            where: { id: f.target.id },
            data: { bloqueioTecnicoEmail: true },
          });
        const id =
          condition === "INEXISTENTE"
            ? randomUUID()
            : condition === "PROPRIO"
              ? f.actor.id
              : f.target.id;
        await expect(
          f.service.issue(id, { confirmado: true }, randomUUID()),
        ).rejects.toThrow();
        expect(
          await db.redefinicaoSenha.count({
            where: { usuarioAlvoId: f.target.id },
          }),
        ).toBe(0);
        expect(
          await db.sessaoAplicacao.count({ where: { usuarioId: f.target.id } }),
        ).toBe(1);
      }),
  );
  it("reverte emissão, invalidação, troca e sessões se a auditoria falhar após gravar", () =>
    withAdminTransferFixture(async (db) => {
      const f = await fixture(db);
      const first = await f.service.issue(
        f.target.id,
        { confirmado: true },
        randomUUID(),
      );
      await f.session();
      const before = await db.redefinicaoSenha.findMany({
        where: { usuarioAlvoId: f.target.id },
      });
      const delegate = db.auditoria as unknown as {
        create: (...args: unknown[]) => Promise<unknown>;
      };
      const original = delegate.create.bind(delegate);
      const spy = vi
        .spyOn(delegate, "create")
        .mockImplementationOnce(async (...args) => {
          await original(...args);
          throw new Error("synthetic audit failure");
        });
      try {
        await expect(
          f.service.issue(f.target.id, { confirmado: true }, randomUUID()),
        ).rejects.toThrow("synthetic audit failure");
      } finally {
        spy.mockRestore();
      }
      expect(
        await db.redefinicaoSenha.findMany({
          where: { usuarioAlvoId: f.target.id },
        }),
      ).toEqual(before);
      expect(
        await db.sessaoAplicacao.count({ where: { usuarioId: f.target.id } }),
      ).toBe(1);
      expect(
        await f.passwords.consume({
          email: f.target.email,
          password: first.password,
          ip: "127.0.0.1",
        }),
      ).toMatchObject({ userId: f.target.id });
    }));
  it("reverte a primeira emissão inteira se a auditoria falhar", () =>
    withAdminTransferFixture(async (db) => {
      const f = await fixture(db);
      const spy = vi
        .spyOn(db.auditoria, "create")
        .mockRejectedValueOnce(new Error("synthetic audit failure"));
      try {
        await expect(
          f.service.issue(f.target.id, { confirmado: true }, randomUUID()),
        ).rejects.toThrow();
      } finally {
        spy.mockRestore();
      }
      expect(
        await db.usuario.findUnique({ where: { id: f.target.id } }),
      ).toMatchObject({ trocaSenhaObrigatoria: false });
      expect(
        await db.sessaoAplicacao.count({ where: { usuarioId: f.target.id } }),
      ).toBe(1);
      expect(
        await db.redefinicaoSenha.count({
          where: { usuarioAlvoId: f.target.id },
        }),
      ).toBe(0);
    }));
  it("serializa duas emissões em conexões reais com somente uma ativa", async () => {
    const f = await fixture(prismaTest);
    try {
      const results = await Promise.all([
        f.service.issue(f.target.id, { confirmado: true }, randomUUID()),
        f.service.issue(f.target.id, { confirmado: true }, randomUUID()),
      ]);
      expect(results[0].password).not.toBe(results[1].password);
      const credentials = await prismaTest.redefinicaoSenha.findMany({
        where: { usuarioAlvoId: f.target.id },
      });
      expect(credentials.filter((x) => x.status === "ATIVA")).toHaveLength(1);
      expect(
        credentials.filter(
          (x) => x.status === "INVALIDADA" && x.senhaHmac === null,
        ),
      ).toHaveLength(1);
    } finally {
      await f.cleanup();
    }
  });
  it("concorrência com troca obrigatória não limpa a obrigação de uma nova emissão", async () => {
    const f = await fixture(prismaTest);
    try {
      await f.service.issue(f.target.id, { confirmado: true }, randomUUID());
      await f.session();
      const results = await Promise.allSettled([
        f.service.issue(f.target.id, { confirmado: true }, randomUUID()),
        f.passwordRepository.clearMandatoryChange(f.target.id, f.sessionId),
      ]);
      expect(results[0].status).toBe("fulfilled");
      expect(
        await prismaTest.usuario.findUnique({ where: { id: f.target.id } }),
      ).toMatchObject({ trocaSenhaObrigatoria: true });
      expect(
        await prismaTest.redefinicaoSenha.count({
          where: { usuarioAlvoId: f.target.id, status: "ATIVA" },
        }),
      ).toBe(1);
      expect(
        await prismaTest.sessaoAplicacao.count({
          where: { usuarioId: f.target.id },
        }),
      ).toBe(0);
    } finally {
      await f.cleanup();
    }
  });
});
