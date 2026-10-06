import { randomInt, randomUUID } from "node:crypto";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { prismaTest as db } from "@/core/database/prisma-test";
import type { PrismaClient, StatusUsuario } from "@/generated/prisma/client";
import { UsuarioStatusService } from "@/modules/admin/usuarios/usuario-status.service";
import { PrismaUsuarioStatusRepository } from "@/modules/admin/usuarios/usuario-status.repository";
import { UsuarioPerfisService } from "@/modules/admin/usuarios/usuario-perfis.service";
import { PrismaUsuarioPerfisRepository } from "@/modules/admin/usuarios/usuario-perfis.repository";
import { PerfilService } from "@/modules/admin/perfis/perfis.service";
import { PrismaPerfilRepository } from "@/modules/admin/perfis/perfis.repository";
import { ResolveSessionAccessService } from "@/modules/auth/session/session-access.service";
import { PrismaSessionAccessRepository } from "@/modules/auth/session/session-access.repository";
import { EnforceSessionPolicyService } from "@/modules/auth/session/session-policy.service";
import { PrismaSessionPolicyRepository } from "@/modules/auth/session/session-policy.repository";
import { AuthorizationService } from "@/modules/auth/authorization/authorization.service";
import { PrismaAuthorizationRepository } from "@/modules/auth/authorization/authorization.repository";
import { createFuncionarioPessoaData } from "../funcionario-fixtures";

const users: string[] = [],
  profiles: string[] = [],
  employees: string[] = [],
  permissions: string[] = [];
let actorId: string;
const authorize = async () => ({ usuarioId: actorId });
const service = (client: PrismaClient = db) =>
  new UsuarioStatusService(
    new PrismaUsuarioStatusRepository(client),
    authorize,
  );
const profileService = () =>
  new UsuarioPerfisService(new PrismaUsuarioPerfisRepository(db), authorize);
async function user(status: StatusUsuario = "ATIVO") {
  const employee = await db.funcionario.create({
    data: {
      ...createFuncionarioPessoaData(),
      cpf: randomInt(10000000000, 99999999999).toString(),
    },
  });
  employees.push(employee.id);
  const u = await db.usuario.create({
    data: {
      email: `${randomUUID()}@cifraengenharia.com.br`,
      authUserId: randomUUID(),
      funcionarioId: employee.id,
      tipoUsuario: "REGULAR",
      status,
    },
  });
  users.push(u.id);
  return u;
}
async function fixture(
  status: StatusUsuario = "ATIVO",
  activeProfile?: boolean,
) {
  actorId = (await user()).id;
  const u = await user(status);
  const p = await db.perfil.create({
    data: { nome: `ADM008 ${randomUUID()}`, ativo: activeProfile ?? true },
  });
  profiles.push(p.id);
  if (activeProfile !== undefined)
    await db.usuarioPerfil.create({
      data: { usuarioId: u.id, perfilId: p.id },
    });
  return { u, p, s: service() };
}
async function change(s: UsuarioStatusService, id: string, extra = {}) {
  const preview = await s.read(id),
    requestId = randomUUID();
  const saved = await s.save(
    id,
    {
      versao: preview.usuario.versao,
      acao: preview.acao,
      confirmado: true,
      impacto: preview.impacto,
      ...extra,
    },
    requestId,
  );
  return { saved, requestId };
}
function session(
  u: Awaited<ReturnType<typeof user>>,
  sessionId = randomUUID(),
) {
  const gateway = {
    signInWithPassword: vi.fn(),
    signOutCurrent: vi.fn(),
    getClaims: async () => ({
      sub: u.authUserId,
      email: u.email,
      app_metadata: { funcionario_id: u.funcionarioId },
      session_id: sessionId,
      iat: Math.floor(Date.now() / 1000),
    }),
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
    access: new ResolveSessionAccessService(
      new PrismaSessionAccessRepository(db),
      gateway,
      policy,
    ),
  };
}
afterEach(async () => {
  await db.auditoria.deleteMany({
    where: {
      OR: [
        { entidadeId: { in: [...users, ...profiles] } },
        { usuarioId: { in: users } },
      ],
    },
  });
  await db.sessaoAplicacao.deleteMany({ where: { usuarioId: { in: users } } });
  await db.usuarioPerfil.deleteMany({ where: { usuarioId: { in: users } } });
  await db.perfilPermissao.deleteMany({
    where: { perfilId: { in: profiles } },
  });
  await db.usuario.deleteMany({ where: { id: { in: users } } });
  await db.perfil.deleteMany({ where: { id: { in: profiles } } });
  await db.permissao.deleteMany({ where: { id: { in: permissions } } });
  await db.funcionario.deleteMany({ where: { id: { in: employees } } });
  users.length = profiles.length = employees.length = permissions.length = 0;
});
afterAll(() => db.$disconnect());
describe("ADM-008 no schema test", () => {
  it.each(["ATIVO", "AGUARDANDO_ACESSO"] as const)(
    "inativa %s com auditoria consistente",
    async (status) => {
      const { u, s } = await fixture(status);
      const { saved, requestId } = await change(s, u.id, {
        motivo: " Vínculo encerrado ",
        revogarSessoes: false,
      });
      expect(saved).toMatchObject({ status: "INATIVO", versao: 2 });
      const audit = await db.auditoria.findFirstOrThrow({
        where: { entidadeId: u.id, requestId },
      });
      expect(audit).toMatchObject({
        usuarioId: actorId,
        acao: "ALTERACAO_STATUS",
        dadosAnteriores: { status },
        dadosNovos: {
          status: "INATIVO",
          motivo: "Vínculo encerrado",
          sessoesEncerradas: false,
        },
        camposAlterados: ["status"],
        versaoEntidade: 2,
      });
    },
  );
  it.each([true, false, undefined])(
    "reativa com perfil ativo=%s",
    async (activeProfile) => {
      const { u, s } = await fixture("INATIVO", activeProfile);
      expect((await change(s, u.id)).saved.status).toBe(
        activeProfile ? "ATIVO" : "AGUARDANDO_ACESSO",
      );
      expect(
        await session(u).access.execute({ iniciarSessao: true }),
      ).toMatchObject({
        status: activeProfile ? "AUTORIZADO" : "AGUARDANDO_ACESSO",
      });
      expect(await db.usuarioPerfil.count({ where: { usuarioId: u.id } })).toBe(
        activeProfile === undefined ? 0 : 1,
      );
    },
  );
  it.each([true, false])(
    "bloqueia inativo independentemente de encerrar sessões=%s",
    async (revogarSessoes) => {
      const { u, p, s } = await fixture("ATIVO", true);
      const old = session(u);
      expect(await old.access.execute({ iniciarSessao: true })).toMatchObject({
        status: "AUTORIZADO",
      });
      await session(u).access.execute({ iniciarSessao: true });
      const actor = await db.usuario.findUniqueOrThrow({
        where: { id: actorId },
      });
      await session(actor).access.execute({ iniciarSessao: true });
      await change(s, u.id, { revogarSessoes });
      expect(
        await db.sessaoAplicacao.count({ where: { usuarioId: u.id } }),
      ).toBe(revogarSessoes ? 0 : 2);
      expect(
        await db.sessaoAplicacao.count({ where: { usuarioId: actorId } }),
      ).toBe(1);
      expect(await old.access.execute()).toEqual({ status: "BLOQUEADO" });
      expect(old.gateway.signOutCurrent).toHaveBeenCalled();
      const newProfile = await db.perfil.create({
        data: { nome: `ADM008 ${randomUUID()}` },
      });
      profiles.push(newProfile.id);
      await expect(
        profileService().preview(u.id, {
          versao: 2,
          perfilIds: [p.id, newProfile.id],
        }),
      ).rejects.toMatchObject({ code: "USUARIO_INATIVO" });
      await change(s, u.id);
      expect(await old.access.execute()).toEqual({
        status: revogarSessoes ? "BLOQUEADO" : "AUTORIZADO",
        ...(revogarSessoes
          ? {}
          : {
              usuarioId: u.id,
              tipoUsuario: "REGULAR",
              identificacao: expect.any(String),
            }),
      });
      const fresh = session(u);
      expect(await fresh.access.execute({ iniciarSessao: true })).toMatchObject(
        { status: "AUTORIZADO" },
      );
    },
  );
  it.each(["auditoria", "sessaoAplicacao"])(
    "falha de %s desfaz status, versão e encerramento das sessões",
    async (source) => {
      const { u } = await fixture("ATIVO", true);
      const old = session(u);
      await old.access.execute({ iniciarSessao: true });
      const failingAudit = db.$extends({
        query: {
          auditoria: {
            async create() {
              throw new Error("audit failure");
            },
          },
        },
      });
      const failingSessions = db.$extends({
        query: {
          sessaoAplicacao: {
            async deleteMany() {
              throw new Error("session failure");
            },
          },
        },
      });
      const failing = source === "auditoria" ? failingAudit : failingSessions;
      await expect(
        change(service(failing as unknown as PrismaClient), u.id, {
          revogarSessoes: true,
        }),
      ).rejects.toThrow(
        source === "auditoria" ? "audit failure" : "session failure",
      );
      expect(
        await db.usuario.findUniqueOrThrow({ where: { id: u.id } }),
      ).toMatchObject({ status: "ATIVO", versao: 1 });
      expect(
        await db.sessaoAplicacao.count({ where: { usuarioId: u.id } }),
      ).toBe(1);
      expect(await db.auditoria.count({ where: { entidadeId: u.id } })).toBe(0);
    },
  );
  it("inativação e atribuição concorrentes não sobrescrevem nem atribuem a inativo", async () => {
    const { u, p, s } = await fixture();
    const ps = profileService();
    const status = await s.read(u.id),
      preview = await ps.preview(u.id, { versao: 1, perfilIds: [p.id] });
    const results = await Promise.allSettled([
      s.save(
        u.id,
        {
          versao: 1,
          acao: status.acao,
          confirmado: true,
          impacto: status.impacto,
        },
        randomUUID(),
      ),
      ps.save(
        u.id,
        {
          versao: 1,
          perfilIds: [p.id],
          confirmado: true,
          impacto: preview.impacto,
        },
        randomUUID(),
      ),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((r) => r.status === "rejected")).toMatchObject([
      { reason: { code: "CONFLITO" } },
    ]);
    const current = await db.usuario.findUniqueOrThrow({ where: { id: u.id } });
    expect(current.versao).toBe(2);
    if (current.status === "INATIVO")
      expect(await db.usuarioPerfil.count({ where: { usuarioId: u.id } })).toBe(
        0,
      );
    else {
      await change(s, u.id);
      expect(
        await db.usuario.findUniqueOrThrow({ where: { id: u.id } }),
      ).toMatchObject({ status: "INATIVO" });
    }
  });
  it("mudança do perfil não reativa inativo e invalida impacto de reativação", async () => {
    const { u, p, s } = await fixture("INATIVO", true);
    const status = await s.read(u.id);
    const ps = new PerfilService(new PrismaPerfilRepository(db), authorize);
    const impact = await ps.preview(p.id, { ativo: false });
    await ps.changeStatus(
      p.id,
      { versao: 1, ativo: false, confirmado: true, impacto: impact.impacto },
      randomUUID(),
    );
    expect(
      await db.usuario.findUniqueOrThrow({ where: { id: u.id } }),
    ).toMatchObject({ status: "INATIVO", versao: 1 });
    await expect(
      s.save(
        u.id,
        {
          versao: 1,
          acao: "REATIVAR",
          confirmado: true,
          impacto: status.impacto,
        },
        randomUUID(),
      ),
    ).rejects.toMatchObject({ code: "IMPACTO_ALTERADO" });
    expect((await change(s, u.id)).saved.status).toBe("AGUARDANDO_ACESSO");
  });
  it("inativação concorrente com remoção do último perfil preserva bloqueio", async () => {
    const { u, s } = await fixture("ATIVO", true);
    const ps = profileService();
    const status = await s.read(u.id);
    const preview = await ps.preview(u.id, { versao: 1, perfilIds: [] });
    const results = await Promise.allSettled([
      s.save(
        u.id,
        {
          versao: 1,
          acao: status.acao,
          confirmado: true,
          impacto: status.impacto,
        },
        randomUUID(),
      ),
      ps.save(
        u.id,
        {
          versao: 1,
          perfilIds: [],
          confirmado: true,
          impacto: preview.impacto,
        },
        randomUUID(),
      ),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((r) => r.status === "rejected")).toMatchObject([
      { reason: { code: "CONFLITO" } },
    ]);
    const current = await db.usuario.findUniqueOrThrow({ where: { id: u.id } });
    if (current.status !== "INATIVO") await change(s, u.id);
    const latest = await db.usuario.findUniqueOrThrow({ where: { id: u.id } });
    const removal = await ps.preview(u.id, {
      versao: latest.versao,
      perfilIds: [],
    });
    await ps.save(
      u.id,
      {
        versao: latest.versao,
        perfilIds: [],
        confirmado: true,
        impacto: removal.impacto,
      },
      randomUUID(),
    );
    expect(
      await db.usuario.findUniqueOrThrow({ where: { id: u.id } }),
    ).toMatchObject({ status: "INATIVO" });
  });
  it("exige a permissão específica usando autorização real", async () => {
    const { u, p } = await fixture();
    const actor = await db.usuario.findUniqueOrThrow({
      where: { id: actorId },
    });
    const code = "admin.usuarios.alterar_status";
    let permission = await db.permissao.findUnique({ where: { codigo: code } });
    if (!permission) {
      permission = await db.permissao.create({ data: { codigo: code } });
      permissions.push(permission.id);
    }
    await db.perfilPermissao.create({
      data: { perfilId: p.id, permissaoId: permission.id },
    });
    const actorSession = session(actor);
    await actorSession.access.execute({ iniciarSessao: true });
    const auth = new AuthorizationService(
      actorSession.access,
      new PrismaAuthorizationRepository(db),
    );
    const s = new UsuarioStatusService(
      new PrismaUsuarioStatusRepository(db),
      (code) => auth.requirePermission(code),
    );
    await expect(s.read(u.id)).rejects.toMatchObject({ code: "ACCESS_DENIED" });
    await db.usuarioPerfil.create({
      data: { usuarioId: actorId, perfilId: p.id },
    });
    expect(await auth.hasPermission("admin.usuarios.visualizar")).toBe(false);
    await expect(change(s, u.id)).resolves.toHaveProperty(
      "saved.status",
      "INATIVO",
    );
    await db.usuarioPerfil.deleteMany({ where: { usuarioId: actorId } });
    await expect(change(s, u.id)).rejects.toMatchObject({
      code: "ACCESS_DENIED",
    });
  });
});
