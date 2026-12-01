import { randomInt, randomUUID } from "node:crypto";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { prismaTest as db } from "@/core/database/prisma-test";
import type {
  PrismaClient,
  StatusUsuario,
  TipoUsuario,
} from "@/generated/prisma/client";
import { UsuarioPerfisService } from "@/modules/admin/usuarios/usuario-perfis.service";
import { PrismaUsuarioPerfisRepository } from "@/modules/admin/usuarios/usuario-perfis.repository";
import { PerfilService } from "@/modules/admin/perfis/perfis.service";
import { PrismaPerfilRepository } from "@/modules/admin/perfis/perfis.repository";
import { PrismaAuthorizationRepository } from "@/modules/auth/authorization/authorization.repository";
import { AuthorizationService } from "@/modules/auth/authorization/authorization.service";
import { PrismaSessionAccessRepository } from "@/modules/auth/session/session-access.repository";
import { ResolveSessionAccessService } from "@/modules/auth/session/session-access.service";
import { createFuncionarioPessoaData } from "../funcionario-fixtures";

const profiles: string[] = [],
  users: string[] = [],
  employees: string[] = [],
  permissions: string[] = [];
let actorId: string;
function service(client: PrismaClient = db) {
  return new UsuarioPerfisService(
    new PrismaUsuarioPerfisRepository(client),
    async () => ({ usuarioId: actorId }),
  );
}
async function user(
  status: StatusUsuario = "AGUARDANDO_ACESSO",
  tipoUsuario: TipoUsuario = "REGULAR",
  comFuncionario = tipoUsuario === "REGULAR",
) {
  const id = randomUUID();
  users.push(id);
  let funcionarioId: string | null = null;
  if (comFuncionario) {
    const f = await db.funcionario.create({
      data: {
        ...createFuncionarioPessoaData(),
        cpf: randomInt(10000000000, 99999999999).toString(),
      },
    });
    employees.push(f.id);
    funcionarioId = f.id;
  }
  return db.usuario.create({
    data: {
      id,
      email: `${id}@cifraengenharia.com.br`,
      authUserId: randomUUID(),
      tipoUsuario,
      status,
      funcionarioId,
    },
  });
}
async function fixture() {
  actorId = (await user("INATIVO", "ADMIN")).id;
  return service();
}
async function profile(ativo = true) {
  const id = randomUUID();
  profiles.push(id);
  return db.perfil.create({ data: { id, nome: `ADM009 ${id}`, ativo } });
}
async function permission(perfilId: string, codigo: string) {
  let p = await db.permissao.findUnique({ where: { codigo } });
  if (!p) {
    p = await db.permissao.create({ data: { codigo } });
    permissions.push(p.id);
  }
  await db.perfilPermissao.create({ data: { perfilId, permissaoId: p.id } });
}
async function change(
  s: UsuarioPerfisService,
  id: string,
  perfilIds: string[],
) {
  const { usuario } = await s.read(id);
  const preview = await s.preview(id, { versao: usuario.versao, perfilIds });
  const requestId = randomUUID();
  const saved = await s.save(
    id,
    {
      versao: usuario.versao,
      perfilIds,
      confirmado: true,
      impacto: preview.impacto,
    },
    requestId,
  );
  return { saved, preview, requestId };
}
function authorization(u: Awaited<ReturnType<typeof user>>) {
  return new AuthorizationService(
    new ResolveSessionAccessService(new PrismaSessionAccessRepository(db), {
      signInWithPassword: vi.fn(),
      signOutCurrent: vi.fn(),
      getClaims: async () => ({
        sub: u.authUserId,
        email: u.email,
        app_metadata: u.funcionarioId
          ? { funcionario_id: u.funcionarioId }
          : { cadastro_publico_email: true },
      }),
    }),
    new PrismaAuthorizationRepository(db),
  );
}
afterEach(async () => {
  // Cleanup only records created by this suite, exclusively in schema test.
  await db.auditoria.deleteMany({
    where: {
      OR: [
        { entidadeId: { in: [...users, ...profiles] } },
        { usuarioId: { in: users } },
      ],
    },
  });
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

describe("ADM-009 no schema test", () => {
  it("libera e revoga o acesso da conta corporativa sem funcionário", async () => {
    const s = await fixture();
    const u = await user("AGUARDANDO_ACESSO", "REGULAR", false);
    const p = await profile();
    await permission(p.id, "rh.cargos.visualizar");
    const auth = authorization(u);

    expect(await auth.hasPermission("rh.cargos.visualizar")).toBe(false);
    expect((await change(s, u.id, [p.id])).saved.status).toBe("ATIVO");
    expect(await auth.hasPermission("rh.cargos.visualizar")).toBe(true);
    expect((await change(s, u.id, [])).saved.status).toBe("AGUARDANDO_ACESSO");
    expect(await auth.hasPermission("rh.cargos.visualizar")).toBe(false);
  });

  it("libera primeiro perfil, deduplica, preserva sobreposição e revoga na próxima requisição", async () => {
    const s = await fixture(),
      u = await user(),
      a = await profile(),
      b = await profile(),
      inactive = await profile(false);
    await permission(a.id, "rh.cargos.visualizar");
    await permission(b.id, "rh.cargos.visualizar");
    await permission(inactive.id, "admin.dashboard.visualizar");
    const auth = authorization(u);
    expect(await auth.hasPermission("rh.cargos.visualizar")).toBe(false);
    const first = await change(s, u.id, [a.id, b.id, a.id, inactive.id]);
    expect(first.saved).toMatchObject({ status: "ATIVO", versao: 2 });
    expect(await db.usuarioPerfil.count({ where: { usuarioId: u.id } })).toBe(
      3,
    );
    expect(await auth.hasPermission("rh.cargos.visualizar")).toBe(true);
    expect(await auth.hasPermission("admin.dashboard.visualizar")).toBe(false);
    const audit = await db.auditoria.findMany({
      where: { entidadeId: u.id, requestId: first.requestId },
    });
    expect(audit.map((a) => a.acao).sort()).toEqual([
      "ALTERACAO_STATUS",
      "ATRIBUICAO_PERFIL",
    ]);
    expect(audit.every((a) => a.usuarioId === actorId)).toBe(true);
    await change(s, u.id, [b.id, inactive.id]);
    expect(await auth.hasPermission("rh.cargos.visualizar")).toBe(true);
    const final = await change(s, u.id, [inactive.id]);
    expect(final.saved.status).toBe("AGUARDANDO_ACESSO");
    expect(await auth.hasPermission("rh.cargos.visualizar")).toBe(false);
    expect(await db.usuarioPerfil.count({ where: { usuarioId: u.id } })).toBe(
      1,
    );
  });
  it("prévia e confirmação ausente não alteram vínculos, versão ou auditoria", async () => {
    const s = await fixture(),
      u = await user(),
      p = await profile();
    await change(s, u.id, [p.id]);
    const preview = await s.preview(u.id, { versao: 2, perfilIds: [] });
    expect(preview.statusDepois).toBe("AGUARDANDO_ACESSO");
    await expect(
      s.save(
        u.id,
        { versao: 2, perfilIds: [], impacto: preview.impacto },
        randomUUID(),
      ),
    ).rejects.toThrow();
    expect(
      await db.usuario.findUniqueOrThrow({ where: { id: u.id } }),
    ).toMatchObject({ status: "ATIVO", versao: 2 });
    expect(await db.usuarioPerfil.count({ where: { usuarioId: u.id } })).toBe(
      1,
    );
    expect(await db.auditoria.count({ where: { entidadeId: u.id } })).toBe(2);
    await change(s, u.id, [p.id, p.id]);
    expect(await db.auditoria.count({ where: { entidadeId: u.id } })).toBe(2);
  });
  it("não atribui perfil a INATIVO; remoção preserva seu bloqueio e o tipo Admin", async () => {
    const s = await fixture(),
      u = await user("INATIVO"),
      p = await profile();
    await expect(change(s, u.id, [p.id])).rejects.toMatchObject({
      code: "USUARIO_INATIVO",
    });
    await db.usuarioPerfil.create({
      data: { usuarioId: u.id, perfilId: p.id },
    });
    await change(s, u.id, []);
    expect(
      await db.usuario.findUniqueOrThrow({ where: { id: u.id } }),
    ).toMatchObject({ status: "INATIVO", tipoUsuario: "REGULAR" });
    // An inactive Admin fixture avoids touching the environment's unique active Admin.
    const admin = await user("INATIVO", "ADMIN");
    await db.usuarioPerfil.create({
      data: { usuarioId: admin.id, perfilId: p.id },
    });
    await change(s, admin.id, []);
    expect(
      await db.usuario.findUniqueOrThrow({ where: { id: admin.id } }),
    ).toMatchObject({ status: "INATIVO", tipoUsuario: "ADMIN" });
  });
  it("falha na auditoria desfaz associação, status e versão", async () => {
    await fixture();
    const u = await user(),
      p = await profile();
    const failing = db.$extends({
      query: {
        auditoria: {
          async create() {
            throw new Error("audit failure");
          },
        },
      },
    });
    await expect(
      change(service(failing as unknown as PrismaClient), u.id, [p.id]),
    ).rejects.toThrow("audit failure");
    expect(
      await db.usuario.findUniqueOrThrow({ where: { id: u.id } }),
    ).toMatchObject({ status: "AGUARDANDO_ACESSO", versao: 1 });
    expect(await db.usuarioPerfil.count({ where: { usuarioId: u.id } })).toBe(
      0,
    );
    expect(await db.auditoria.count({ where: { entidadeId: u.id } })).toBe(0);
  });
  it("duas gravações concorrentes com a mesma versão não sobrescrevem", async () => {
    const s = await fixture(),
      u = await user(),
      a = await profile(),
      b = await profile();
    const pa = await s.preview(u.id, { versao: 1, perfilIds: [a.id] });
    const pb = await s.preview(u.id, { versao: 1, perfilIds: [b.id] });
    const outcomes = await Promise.allSettled(
      [pa, pb].map((p) =>
        s.save(
          u.id,
          {
            versao: 1,
            perfilIds: p.perfilIds,
            confirmado: true,
            impacto: p.impacto,
          },
          randomUUID(),
        ),
      ),
    );
    expect(outcomes.filter((o) => o.status === "fulfilled")).toHaveLength(1);
    expect(outcomes.filter((o) => o.status === "rejected")).toMatchObject([
      { reason: { code: "CONFLITO" } },
    ]);
    expect(await db.usuarioPerfil.count({ where: { usuarioId: u.id } })).toBe(
      1,
    );
    expect(
      await db.usuario.findUniqueOrThrow({ where: { id: u.id } }),
    ).toMatchObject({ status: "ATIVO", versao: 2 });
  });
  it("alteração de status do perfil invalida confirmação mesmo sem mudar versão do usuário", async () => {
    const s = await fixture(),
      u = await user(),
      p = await profile();
    const preview = await s.preview(u.id, { versao: 1, perfilIds: [p.id] });
    const ps = new PerfilService(new PrismaPerfilRepository(db), async () => ({
      usuarioId: actorId,
    }));
    const impact = await ps.preview(p.id, { ativo: false });
    await ps.changeStatus(
      p.id,
      { versao: 1, ativo: false, confirmado: true, impacto: impact.impacto },
      randomUUID(),
    );
    await expect(
      s.save(
        u.id,
        {
          versao: 1,
          perfilIds: [p.id],
          confirmado: true,
          impacto: preview.impacto,
        },
        randomUUID(),
      ),
    ).rejects.toMatchObject({ code: "IMPACTO_ALTERADO" });
    expect(await db.usuarioPerfil.count({ where: { usuarioId: u.id } })).toBe(
      0,
    );
  });
  it("permite a capacidade específica sem conceder consulta administrativa ampla", async () => {
    await fixture();
    const actor = await user("ATIVO"),
      u = await user(),
      p = await profile();
    await permission(p.id, "admin.usuarios.gerenciar_perfis");
    await db.usuarioPerfil.create({
      data: { usuarioId: actor.id, perfilId: p.id },
    });
    const auth = authorization(actor);
    const s = new UsuarioPerfisService(
      new PrismaUsuarioPerfisRepository(db),
      (code) => auth.requirePermission(code),
    );
    expect(await auth.hasPermission("admin.usuarios.visualizar")).toBe(false);
    await expect(s.read(u.id)).resolves.toHaveProperty("usuario.id", u.id);
    await db.usuarioPerfil.deleteMany({ where: { usuarioId: actor.id } });
    await expect(s.read(u.id)).rejects.toMatchObject({ code: "ACCESS_DENIED" });
    expect(await db.usuarioPerfil.count({ where: { usuarioId: u.id } })).toBe(
      0,
    );
  });
});
