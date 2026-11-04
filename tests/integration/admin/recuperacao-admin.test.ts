import { randomInt, randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import { prismaTest } from "@/core/database/prisma-test";
import { withAdminTransferFixture } from "../admin-transfer-fixture";
import { createFuncionarioPessoaData } from "../funcionario-fixtures";
import {
  AdminRecoveryService,
  ADMIN_RECOVERY_PERMISSION,
} from "@/modules/admin/recuperacao-admin/recuperacao-admin.service";
import { PrismaAdminRecoveryRepository } from "@/modules/admin/recuperacao-admin/recuperacao-admin.repository";
import { TemporaryPasswordService } from "@/modules/auth/senha-temporaria/temporary-password.service";
import { PrismaTemporaryPasswordRepository } from "@/modules/auth/senha-temporaria/temporary-password.repository";
import { TemporaryPasswordHmac } from "@/modules/auth/senha-temporaria/credential";
import { EventoNotificacaoService } from "@/modules/admin/notificacoes/eventos.service";
import { PrismaEventoNotificacaoRepository } from "@/modules/admin/notificacoes/eventos.repository";
import { AuthorizationService } from "@/modules/auth/authorization/authorization.service";
import { PrismaAuthorizationRepository } from "@/modules/auth/authorization/authorization.repository";
import { PrismaEntregaRepository } from "@/modules/admin/notificacoes/entregas.repository";
import { EntregaNotificacaoService } from "@/modules/admin/notificacoes/entregas.service";
import { EnforceSessionPolicyService } from "@/modules/auth/session/session-policy.service";
import { PrismaSessionPolicyRepository } from "@/modules/auth/session/session-policy.repository";

afterAll(() => prismaTest.$disconnect());
async function fixture(db: PrismaClient) {
  // Historical suite residues are preserved by the outer rollback. Only the
  // synthetic Admin below participates in this test; the guard stays enabled.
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
  const funcionario = await db.funcionario.create({
    data: {
      ...createFuncionarioPessoaData(),
      cpf: String(randomInt(10_000_000_000, 99_999_999_999)),
    },
  });
  const profile = await db.perfil.create({
    data: { nome: `recovery-${randomUUID()}` },
  });
  const permission = await db.permissao.upsert({
    where: { codigo: ADMIN_RECOVERY_PERMISSION },
    create: { codigo: ADMIN_RECOVERY_PERMISSION },
    update: {},
  });
  await db.perfilPermissao.create({
    data: { perfilId: profile.id, permissaoId: permission.id },
  });
  const actor = await db.usuario.create({
    data: {
      authUserId: randomUUID(),
      email: `${randomUUID()}@cifraengenharia.com.br`,
      funcionarioId: funcionario.id,
      status: "ATIVO",
      perfis: { create: { perfilId: profile.id } },
    },
  });
  const loader = {
    execute: vi.fn(async () => ({
      status: "AUTORIZADO" as const,
      usuarioId: actor.id,
      tipoUsuario: actor.tipoUsuario,
      identificacao: "Responsável",
    })),
  };
  const authorization = new AuthorizationService(
    loader,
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
  let now = new Date();
  const passwords = new TemporaryPasswordService(
    new PrismaTemporaryPasswordRepository(db),
    policy,
    new TemporaryPasswordHmac(() => Buffer.alloc(32, 38)),
    () => now,
  );
  const events = new EventoNotificacaoService(
    new PrismaEventoNotificacaoRepository(db),
  );
  const service = new AdminRecoveryService(
    new PrismaAdminRecoveryRepository(db),
    passwords,
    events,
    (permission) => authorization.requirePermission(permission),
    () => now,
  );
  const input = () => ({
    requestId: randomUUID(),
    expectedAdminId: admin.id,
    confirmed: true,
  });
  const sessionId = randomUUID();
  await db.sessaoAplicacao.create({
    data: {
      sessionId,
      usuarioId: admin.id,
      iniciadaEm: now,
      ultimaAtividadeEm: now,
      timeoutInatividadeMinutos: 240,
      duracaoMaximaHoras: 8,
    },
  });
  return {
    admin,
    actor,
    profile,
    service,
    passwords,
    events,
    authorization,
    loader,
    input,
    sessionId,
    policy,
    advance: (minutes: number) => {
      now = new Date(now.getTime() + minutes * 60_000);
    },
  };
}

describe("DAN-38 / Docker local / test com rollback", () => {
  it("solicitações concorrentes preservam idempotência e uma única senha ativa", () =>
    withAdminTransferFixture(async (db) => {
      const f = await fixture(db),
        input = f.input();
      const same = await Promise.all([
        f.service.recover(input),
        f.service.recover(input),
      ]);
      expect(same.map((x) => x.status).sort()).toEqual([
        "EMITIDA",
        "JA_PROCESSADA",
      ]);
      await Promise.all([
        f.service.recover(f.input()),
        f.service.recover(f.input()),
      ]);
      expect(
        await db.redefinicaoSenha.count({
          where: { usuarioAlvoId: f.admin.id, status: "ATIVA" },
        }),
      ).toBe(1);
      expect(
        await db.eventoNotificacao.count({ where: { alvoId: f.admin.id } }),
      ).toBe(3);
    }));
  it("autoriza somente o perfil exclusivo e grava credencial, sessões, auditoria e avisos atomicamente", () =>
    withAdminTransferFixture(async (db) => {
      const f = await fixture(db);
      expect(
        await f.authorization.hasPermission("admin.usuarios.visualizar"),
      ).toBe(false);
      expect(
        await f.authorization.hasPermission("admin.dashboard.visualizar"),
      ).toBe(false);
      expect(await f.service.current()).toEqual({ id: f.admin.id });
      const input = f.input();
      const result = await f.service.recover(input);
      expect(result.status).toBe("EMITIDA");
      if (result.status !== "EMITIDA") throw new Error("expected issuance");
      expect(result.expiresAt.getTime() - Date.now()).toBeGreaterThan(
        29 * 60_000,
      );
      expect(
        await db.sessaoAplicacao.count({ where: { usuarioId: f.admin.id } }),
      ).toBe(0);
      const updated = await db.usuario.findUniqueOrThrow({
        where: { id: f.admin.id },
      });
      expect(updated).toMatchObject({
        ...f.admin,
        trocaSenhaObrigatoria: true,
        updatedAt: expect.any(Date),
      });
      expect(
        await db.usuario.count({
          where: { tipoUsuario: "ADMIN", status: "ATIVO" },
        }),
      ).toBe(1);
      const event = await db.eventoNotificacao.findUniqueOrThrow({
        where: { id: input.requestId },
        include: { destinatarios: true },
      });
      expect(event).toMatchObject({
        actorId: f.actor.id,
        alvoId: f.admin.id,
        obrigatorio: true,
        tipo: "ADMIN_RECUPERADO",
      });
      expect(event.destinatarios).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ canal: "ERP", usuarioId: f.admin.id }),
          expect.objectContaining({
            canal: "EMAIL",
            email: f.admin.email,
            usuarioId: f.admin.id,
          }),
        ]),
      );
      expect(
        await db.entregaNotificacao.count({
          where: {
            destinatario: { eventoId: input.requestId },
            status: "PENDENTE",
          },
        }),
      ).toBe(1);
      const audits = await db.auditoria.findMany({
        where: { requestId: input.requestId },
      });
      expect(
        audits.some(
          (x) => x.entidade === "REDEFINICAO_SENHA" && x.acao === "EMISSAO",
        ),
      ).toBe(true);
      const notices = await db.notificacao.findMany({
        where: { destinatarioId: f.admin.id },
      });
      expect(notices).toHaveLength(1);
      expect(JSON.stringify({ audits, notices, event })).not.toContain(
        result.password,
      );
      const credential = await db.redefinicaoSenha.findFirstOrThrow({
        where: { usuarioAlvoId: f.admin.id },
      });
      expect(JSON.stringify({ audits, notices, event })).not.toContain(
        credential.senhaHmac!,
      );
      const sessionPolicy = new EnforceSessionPolicyService(
        new PrismaSessionPolicyRepository(db),
        f.policy,
      );
      await expect(
        sessionPolicy.execute({
          usuarioId: f.admin.id,
          iniciarSessao: false,
          claims: {
            sub: f.admin.authUserId,
            email: f.admin.email,
            session_id: f.sessionId,
            iat: Math.floor(Date.now() / 1000),
          },
        }),
      ).rejects.toThrow();
    }));
  it("replay não reemite nem duplica avisos; nova solicitação invalida a anterior", () =>
    withAdminTransferFixture(async (db) => {
      const f = await fixture(db),
        input = f.input();
      const first = await f.service.recover(input);
      expect(await f.service.recover(input)).toEqual({
        status: "JA_PROCESSADA",
      });
      expect(
        await db.redefinicaoSenha.count({
          where: { usuarioAlvoId: f.admin.id },
        }),
      ).toBe(1);
      expect(
        await db.notificacao.count({ where: { destinatarioId: f.admin.id } }),
      ).toBe(1);
      const second = await f.service.recover(f.input());
      if (first.status !== "EMITIDA" || second.status !== "EMITIDA")
        throw new Error("expected issuance");
      expect(second.password).not.toBe(first.password);
      const records = await db.redefinicaoSenha.findMany({
        where: { usuarioAlvoId: f.admin.id },
      });
      expect(records.filter((x) => x.status === "ATIVA")).toHaveLength(1);
      expect(
        records.find((x) => x.status === "INVALIDADA")?.senhaHmac,
      ).toBeNull();
      await expect(
        f.passwords.consume({
          email: f.admin.email,
          password: first.password,
          ip: "127.0.0.1",
        }),
      ).rejects.toThrow();
      expect(
        await f.passwords.consume({
          email: f.admin.email,
          password: second.password,
          ip: "127.0.0.1",
        }),
      ).toMatchObject({ userId: f.admin.id });
      await expect(
        f.passwords.consume({
          email: f.admin.email,
          password: second.password,
          ip: "127.0.0.1",
        }),
      ).rejects.toThrow();
    }));
  it("expira a credencial sem restaurar acesso operacional", () =>
    withAdminTransferFixture(async (db) => {
      const f = await fixture(db),
        result = await f.service.recover(f.input());
      if (result.status !== "EMITIDA") throw new Error("expected issuance");
      f.advance(31);
      await expect(
        f.passwords.consume({
          email: f.admin.email,
          password: result.password,
          ip: "127.0.0.1",
        }),
      ).rejects.toThrow();
      expect(
        await db.redefinicaoSenha.findFirst({
          where: { usuarioAlvoId: f.admin.id },
        }),
      ).toMatchObject({ status: "EXPIRADA", senhaHmac: null });
      expect(
        await db.usuario.findUnique({ where: { id: f.admin.id } }),
      ).toMatchObject({ trocaSenhaObrigatoria: true });
    }));
  it.each(["audit", "notice", "delivery"])(
    "rollback completo se falha em %s",
    (failure) =>
      withAdminTransferFixture(async (db) => {
        const f = await fixture(db);
        // Injection through the same Prisma transaction, after the real write.
        const delegate = (failure === "audit"
          ? db.auditoria
          : failure === "notice"
            ? db.notificacao
            : db.entregaNotificacao) as unknown as Record<
          string,
          (...args: unknown[]) => Promise<unknown>
        >;
        const method = failure === "delivery" ? "createMany" : "create";
        const original = delegate[method as keyof typeof delegate] as (
          ...args: unknown[]
        ) => Promise<unknown>;
        const spy = vi
          .spyOn(delegate, method)
          .mockImplementationOnce(async (...args: unknown[]) => {
            await original.apply(delegate, args);
            throw new Error("synthetic persistence failure");
          });
        try {
          await expect(f.service.recover(f.input())).rejects.toThrow(
            "synthetic persistence failure",
          );
        } finally {
          spy.mockRestore();
        }
        expect(
          await db.redefinicaoSenha.count({
            where: { usuarioAlvoId: f.admin.id },
          }),
        ).toBe(0);
        expect(
          await db.notificacao.count({ where: { destinatarioId: f.admin.id } }),
        ).toBe(0);
        expect(
          await db.eventoNotificacao.count({ where: { alvoId: f.admin.id } }),
        ).toBe(0);
        expect(
          await db.auditoria.count({ where: { usuarioId: f.actor.id } }),
        ).toBe(0);
        expect(
          await db.sessaoAplicacao.count({ where: { usuarioId: f.admin.id } }),
        ).toBe(1);
        expect(
          await db.usuario.findUnique({ where: { id: f.admin.id } }),
        ).toMatchObject({ trocaSenhaObrigatoria: false });
      }),
  );
  it("nega permissão revogada, Admin bloqueado e página aberta antes de substituição", () =>
    withAdminTransferFixture(async (db) => {
      const f = await fixture(db);
      await db.perfil.update({
        where: { id: f.profile.id },
        data: { ativo: false },
      });
      await expect(f.service.recover(f.input())).rejects.toThrow();
      await db.perfil.update({
        where: { id: f.profile.id },
        data: { ativo: true },
      });
      await db.usuario.update({
        where: { id: f.admin.id },
        data: { bloqueioTecnicoEmail: true },
      });
      expect(await f.service.current()).toBeNull();
      await expect(f.service.recover(f.input())).rejects.toThrow();
      await db.usuario.update({
        where: { id: f.admin.id },
        data: { status: "INATIVO", bloqueioTecnicoEmail: false },
      });
      const successor = await db.usuario.create({
        data: {
          authUserId: randomUUID(),
          email: `${randomUUID()}@cifraengenharia.com.br`,
          tipoUsuario: "ADMIN",
          status: "ATIVO",
        },
      });
      await expect(f.service.recover(f.input())).rejects.toThrow();
      expect(await f.service.current()).toEqual({ id: successor.id });
      expect(
        await db.redefinicaoSenha.count({
          where: { usuarioAlvoId: successor.id },
        }),
      ).toBe(0);
    }));
  it("falha SMTP mantém recuperação; entrega usa retry e pendência sem segredo", () =>
    withAdminTransferFixture(async (db) => {
      const f = await fixture(db),
        input = f.input();
      const result = await f.service.recover(input);
      const enviar = vi.fn(async () => "DEFINITIVA" as const);
      const delivery = new EntregaNotificacaoService(
        new PrismaEntregaRepository(db),
        { enviar },
        // This case verifies persistence on SMTP failure; elapsed-time guards
        // have their own deterministic tests and must not depend on CI load.
        () => 0,
      );
      expect(await delivery.processarEvento(input.requestId)).toMatchObject({
        falhas: 1,
      });
      expect(enviar).toHaveBeenCalledWith(
        expect.objectContaining({ email: f.admin.email }),
      );
      if (result.status !== "EMITIDA") throw new Error("expected issuance");
      expect(JSON.stringify(enviar.mock.calls)).not.toContain(result.password);
      expect(
        await db.entregaNotificacao.findFirst({
          where: { destinatario: { eventoId: input.requestId } },
        }),
      ).toMatchObject({ status: "FALHA", pendenciaId: expect.any(String) });
      expect(
        await db.redefinicaoSenha.count({
          where: { usuarioAlvoId: f.admin.id, status: "ATIVA" },
        }),
      ).toBe(1);
      expect(
        await db.usuario.findUnique({ where: { id: f.admin.id } }),
      ).toMatchObject({ trocaSenhaObrigatoria: true });
    }));
  it("preparação lenta preserva recuperação e entrega pendente sem iniciar SMTP", () =>
    withAdminTransferFixture(async (db) => {
      const f = await fixture(db),
        input = f.input();
      await f.service.recover(input);
      let elapsed = 0;
      const repository = new PrismaEntregaRepository(db);
      const acquire = repository.adquirir.bind(repository);
      const acquisition = vi
        .spyOn(repository, "adquirir")
        .mockImplementation(async (owner) => {
          const acquired = await acquire(owner);
          elapsed += 2500;
          return acquired;
        });
      const enviar = vi.fn(async () => "DEFINITIVA" as const);
      const delivery = new EntregaNotificacaoService(
        repository,
        { enviar },
        () => elapsed,
      );
      expect(await delivery.processarEvento(input.requestId)).toMatchObject({
        processadas: 0,
        falhas: 0,
      });
      expect(enviar).not.toHaveBeenCalled();
      expect(
        await db.entregaNotificacao.findFirst({
          where: { destinatario: { eventoId: input.requestId } },
        }),
      ).toMatchObject({
        status: "PENDENTE",
        execucaoId: null,
        pendenciaId: null,
      });
      expect(
        await db.redefinicaoSenha.count({
          where: { usuarioAlvoId: f.admin.id, status: "ATIVA" },
        }),
      ).toBe(1);
      expect(
        await db.usuario.findUnique({ where: { id: f.admin.id } }),
      ).toMatchObject({ trocaSenhaObrigatoria: true });
      acquisition.mockRestore();
      expect(await delivery.processarEvento(input.requestId)).toMatchObject({
        processadas: 1,
        falhas: 1,
      });
      expect(enviar).toHaveBeenCalledOnce();
    }));
});
