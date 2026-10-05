import { randomInt, randomUUID } from "node:crypto";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { prismaTest as db } from "@/core/database/prisma-test";
import type {
  PrismaClient,
  StatusUsuario,
  TipoUsuario,
} from "@/generated/prisma/client";
import { PrismaPerfilRepository } from "@/modules/admin/perfis/perfis.repository";
import { PerfilService } from "@/modules/admin/perfis/perfis.service";
import { PrismaAuthorizationRepository } from "@/modules/auth/authorization/authorization.repository";
import { AuthorizationService } from "@/modules/auth/authorization/authorization.service";
import { PrismaSessionAccessRepository } from "@/modules/auth/session/session-access.repository";
import { ResolveSessionAccessService } from "@/modules/auth/session/session-access.service";
import { PrismaCriarUsuarioRepository } from "@/modules/admin/usuarios/criar-usuario.repository";
import { createFuncionarioPessoaData } from "../funcionario-fixtures";

const profiles: string[] = [],
  users: string[] = [],
  employees: string[] = [],
  permissions: string[] = [];
let actorId: string;
function service(client: PrismaClient = db) {
  return new PerfilService(new PrismaPerfilRepository(client), async () => ({
    usuarioId: actorId,
  }));
}
async function user(
  status: StatusUsuario = "ATIVO",
  tipoUsuario: TipoUsuario = "REGULAR",
) {
  const id = randomUUID();
  users.push(id);
  let funcionarioId: string | null = null;
  if (tipoUsuario === "REGULAR") {
    const employee = await db.funcionario.create({
      data: {
        ...createFuncionarioPessoaData(),
        cpf: randomInt(10000000000, 99999999999).toString(),
      },
    });
    employees.push(employee.id);
    funcionarioId = employee.id;
  }
  return db.usuario.create({
    data: {
      id,
      authUserId: randomUUID(),
      email: `${id}@cifraengenharia.com.br`,
      status,
      tipoUsuario,
      funcionarioId,
    },
  });
}
async function fixture() {
  actorId = (await user("INATIVO", "ADMIN")).id;
  return service();
}
async function profile(ativo = true, nome = `Perfil ${randomUUID()}`) {
  const id = randomUUID();
  profiles.push(id);
  return db.perfil.create({ data: { id, nome, ativo } });
}
async function link(usuarioId: string, perfilId: string) {
  await db.usuarioPerfil.create({ data: { usuarioId, perfilId } });
}
async function change(s: PerfilService, id: string, ativo: boolean) {
  const p = await s.preview(id, { ativo });
  return s.changeStatus(
    id,
    { ativo, versao: p.perfil.versao, confirmado: true, impacto: p.impacto },
    randomUUID(),
  );
}
afterEach(async () => {
  // Only fixture-owned records, in the isolated test schema.
  await db.auditoria.deleteMany({
    where: {
      OR: [
        { entidadeId: { in: [...profiles, ...users] } },
        { usuarioId: { in: users } },
      ],
    },
  });
  await db.usuarioPerfil.deleteMany({ where: { perfilId: { in: profiles } } });
  await db.perfilPermissao.deleteMany({
    where: { perfilId: { in: profiles } },
  });
  await db.usuario.deleteMany({ where: { id: { in: users } } });
  await db.perfil.deleteMany({ where: { id: { in: profiles } } });
  await db.permissao.deleteMany({ where: { id: { in: permissions } } });
  await db.funcionario.deleteMany({ where: { id: { in: employees } } });
  profiles.length = users.length = employees.length = permissions.length = 0;
});
afterAll(() => db.$disconnect());

async function catalogPermission(codigo: string) {
  const existing = await db.permissao.findUnique({ where: { codigo } });
  if (existing) return existing;
  const created = await db.permissao.create({ data: { codigo } });
  permissions.push(created.id);
  return created;
}
async function permissionChange(
  s: PerfilService,
  id: string,
  codigos: string[],
) {
  const { perfil } = await s.permissions(id);
  const preview = await s.previewPermissions(id, {
    versao: perfil.versao,
    codigos,
  });
  const requestId = randomUUID();
  const saved = await s.changePermissions(
    id,
    {
      versao: perfil.versao,
      codigos,
      confirmado: true,
      impacto: preview.impacto,
    },
    requestId,
  );
  return { saved, preview, requestId };
}

describe("ADM-011 no schema test", () => {
  it("adiciona e remove sem usuários, exige confirmação e audita apenas diferenças", async () => {
    const s = await fixture(),
      p = await profile();
    const a = await catalogPermission("admin.perfis.visualizar");
    const b = await catalogPermission("admin.dashboard.visualizar");
    const first = await permissionChange(s, p.id, [a.codigo, b.codigo]);
    expect(first.preview.usuarios).toEqual([]);
    expect(await db.perfilPermissao.count({ where: { perfilId: p.id } })).toBe(
      2,
    );
    const preview = await s.previewPermissions(p.id, {
      versao: 2,
      codigos: [b.codigo],
    });
    await expect(
      s.changePermissions(
        p.id,
        { versao: 2, codigos: [b.codigo], impacto: preview.impacto },
        randomUUID(),
      ),
    ).rejects.toThrow();
    expect(await db.perfilPermissao.count({ where: { perfilId: p.id } })).toBe(
      2,
    );
    const second = await permissionChange(s, p.id, [b.codigo]);
    const audit = await db.auditoria.findFirstOrThrow({
      where: { entidadeId: p.id, requestId: second.requestId },
    });
    expect(audit).toMatchObject({
      acao: "ALTERACAO_PERMISSOES",
      usuarioId: actorId,
      versaoEntidade: 3,
      dadosAnteriores: { permissaoIds: [a.id] },
      dadosNovos: { permissaoIds: [] },
      camposAlterados: ["permissaoIds"],
    });
    expect(
      await db.perfilPermissao.findMany({ where: { perfilId: p.id } }),
    ).toMatchObject([{ permissaoId: b.id }]);
    const unchanged = await permissionChange(s, p.id, [b.codigo]);
    expect(unchanged.saved.versao).toBe(3);
    expect(await db.auditoria.count({ where: { entidadeId: p.id } })).toBe(2);
    await expect(
      s.previewPermissions(p.id, { versao: 3, codigos: ["admin.inventada"] }),
    ).rejects.toMatchObject({ code: "PERMISSAO_INVALIDA" });
  });
  it("trata muitos usuários, sobreposição, perfil inativo e exceções sem alterar status", async () => {
    const s = await fixture(),
      p = await profile(),
      other = await profile();
    const inactiveProfile = await profile(false);
    const permission = await catalogPermission("admin.perfis.visualizar");
    const regulars: Awaited<ReturnType<typeof user>>[] = [];
    for (let i = 0; i < 24; i++) {
      const u = await user();
      regulars.push(u);
      await link(u.id, p.id);
    }
    const inactive = await user("INATIVO"),
      waiting = await user("AGUARDANDO_ACESSO");
    for (const id of [inactive.id, waiting.id, actorId]) await link(id, p.id);
    await link(regulars[0].id, other.id);
    await link(regulars[1].id, inactiveProfile.id);
    await permissionChange(s, other.id, [permission.codigo]);
    await permissionChange(s, inactiveProfile.id, [permission.codigo]);
    const add = await permissionChange(s, p.id, [permission.codigo]);
    expect(add.preview.usuarios).toHaveLength(27);
    expect(
      add.preview.usuarios.find((u) => u.id === regulars[0].id)?.concedidas,
    ).toEqual([]);
    expect(
      add.preview.usuarios.find((u) => u.id === regulars[1].id)?.concedidas,
    ).toEqual([permission.codigo]);
    const remove = await permissionChange(s, p.id, []);
    expect(
      remove.preview.usuarios.find((u) => u.id === regulars[0].id),
    ).toMatchObject({
      perdidas: [],
      mantidasPorOutroPerfil: [permission.codigo],
    });
    expect(
      remove.preview.usuarios.find((u) => u.id === regulars[1].id)?.perdidas,
    ).toEqual([permission.codigo]);
    for (const id of [inactive.id, waiting.id, actorId]) {
      expect(remove.preview.usuarios.find((u) => u.id === id)).toMatchObject({
        perdidas: [],
        concedidas: [],
      });
    }
    expect(
      await db.usuario.findUniqueOrThrow({ where: { id: regulars[1].id } }),
    ).toMatchObject({ status: "ATIVO", versao: 1 });
    expect(
      await db.usuario.findUniqueOrThrow({ where: { id: inactive.id } }),
    ).toMatchObject({ status: "INATIVO", versao: 1 });
    const inactivePreview = await s.previewPermissions(inactiveProfile.id, {
      versao: 2,
      codigos: [],
    });
    expect(inactivePreview.usuarios[0].perdidas).toEqual([]);
  });
  it("observa concessão e remoção na próxima requisição e isola recuperação do Admin", async () => {
    const s = await fixture(),
      p = await profile(),
      u = await user();
    await link(u.id, p.id);
    const permission = await catalogPermission("admin.perfis.visualizar");
    const recovery = await catalogPermission(
      "admin.usuarios.redefinir_senha_admin",
    );
    const authorization = new AuthorizationService(
      new ResolveSessionAccessService(new PrismaSessionAccessRepository(db), {
        signInWithPassword: vi.fn(),
        signOutCurrent: vi.fn(),
        getClaims: async () => ({
          sub: u.authUserId,
          email: u.email,
          app_metadata: { funcionario_id: u.funcionarioId },
        }),
      }),
      new PrismaAuthorizationRepository(db),
    );
    await expect(
      authorization.requirePermission(permission.codigo),
    ).rejects.toMatchObject({ code: "ACCESS_DENIED" });
    await permissionChange(s, p.id, [permission.codigo]);
    await expect(
      authorization.requirePermission(permission.codigo),
    ).resolves.toMatchObject({ usuarioId: u.id });
    await permissionChange(s, p.id, [recovery.codigo]);
    await expect(
      authorization.requirePermission(permission.codigo),
    ).rejects.toMatchObject({ code: "ACCESS_DENIED" });
    await expect(
      authorization.requirePermission(recovery.codigo),
    ).resolves.toMatchObject({ usuarioId: u.id });
    const protectedService = new PerfilService(
      new PrismaPerfilRepository(db),
      (code) => authorization.requirePermission(code),
    );
    await expect(protectedService.permissions(p.id)).rejects.toMatchObject({
      code: "ACCESS_DENIED",
    });
    await expect(
      protectedService.previewPermissions(p.id, { versao: 3, codigos: [] }),
    ).rejects.toMatchObject({ code: "ACCESS_DENIED" });
    await expect(
      protectedService.changePermissions(p.id, {}, randomUUID()),
    ).rejects.toMatchObject({ code: "ACCESS_DENIED" });
    expect(
      await authorization.hasPermission("admin.dashboard.visualizar"),
    ).toBe(false);
  });
  it("desfaz associações e versão quando a auditoria falha", async () => {
    const s = await fixture(),
      p = await profile();
    const a = await catalogPermission("admin.perfis.visualizar");
    const b = await catalogPermission("admin.dashboard.visualizar");
    await permissionChange(s, p.id, [a.codigo]);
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
      permissionChange(service(failing as unknown as PrismaClient), p.id, [
        b.codigo,
      ]),
    ).rejects.toThrow("audit failure");
    expect(
      await db.perfil.findUniqueOrThrow({ where: { id: p.id } }),
    ).toMatchObject({ versao: 2 });
    expect(
      await db.perfilPermissao.findMany({ where: { perfilId: p.id } }),
    ).toMatchObject([{ permissaoId: a.id }]);
    expect(await db.auditoria.count({ where: { entidadeId: p.id } })).toBe(1);
  });
  it("recusa prévia após novos usuários e mudança de sobreposição; serializa gravações concorrentes", async () => {
    const s = await fixture(),
      p = await profile(),
      other = await profile();
    const permission = await catalogPermission("admin.perfis.visualizar");
    const data = { versao: 1, codigos: [permission.codigo] };
    const emptyPreview = await s.previewPermissions(p.id, data);
    const u = await user();
    await link(u.id, p.id);
    await link(u.id, other.id);
    const save = (impacto: string) =>
      s.changePermissions(
        p.id,
        { ...data, confirmado: true, impacto },
        randomUUID(),
      );
    await expect(save(emptyPreview.impacto)).rejects.toMatchObject({
      code: "IMPACTO_ALTERADO",
    });
    const beforeOverlap = await s.previewPermissions(p.id, data);
    await permissionChange(s, other.id, [permission.codigo]);
    await expect(save(beforeOverlap.impacto)).rejects.toMatchObject({
      code: "IMPACTO_ALTERADO",
    });
    const fresh = await s.previewPermissions(p.id, data);
    const results = await Promise.allSettled([
      save(fresh.impacto),
      save(fresh.impacto),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.find((r) => r.status === "rejected")).toMatchObject({
      reason: { code: "CONFLITO" },
    });
    expect(await db.perfilPermissao.count({ where: { perfilId: p.id } })).toBe(
      1,
    );
  });
});

describe("ADM-010 no schema test", () => {
  it("cria, edita, audita e bloqueia nome normalizado ativo/inativo e versão antiga", async () => {
    const s = await fixture();
    const nome = `Perfil ${randomUUID()}`;
    const saved = await s.create(
      { nome: ` ${nome} `, descricao: "Descrição" },
      randomUUID(),
    );
    profiles.push(saved.id);
    expect(saved.nome).toBe(nome);
    expect(
      await db.perfilPermissao.count({ where: { perfilId: saved.id } }),
    ).toBe(0);
    await expect(
      s.create({ nome: nome.toUpperCase().replace(" ", "   ") }, randomUUID()),
    ).rejects.toMatchObject({ code: "DUPLICADO" });
    const edited = await s.update(
      saved.id,
      { nome, descricao: "Nova", versao: 1 },
      randomUUID(),
    );
    expect(edited.versao).toBe(2);
    await expect(
      s.update(saved.id, { nome, versao: 1 }, randomUUID()),
    ).rejects.toMatchObject({ code: "CONFLITO" });
    await change(s, saved.id, false);
    await expect(s.create({ nome }, randomUUID())).rejects.toMatchObject({
      code: "DUPLICADO",
      existente: { ativo: false },
    });
    const audit = await db.auditoria.findFirstOrThrow({
      where: { entidadeId: saved.id, acao: "ATUALIZACAO" },
    });
    expect(audit.dadosNovos).toMatchObject({ nome, descricao: "Nova" });
  });
  it("serializa criações equivalentes e preserva acentos e nomes legados", async () => {
    const s = await fixture();
    const nome = `Nome ${randomUUID()}`;
    const results = await Promise.allSettled([
      s.create({ nome }, randomUUID()),
      s.create({ nome: nome.toUpperCase() }, randomUUID()),
    ]);
    for (const r of results)
      if (r.status === "fulfilled") profiles.push(r.value.id);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const legacy = await profile(true, ` Legado   ${randomUUID()} `);
    await expect(
      s.create({ nome: legacy.nome.trim().replace(/\s+/g, " ") }, randomUUID()),
    ).rejects.toMatchObject({ code: "DUPLICADO" });
    expect(
      (await db.perfil.findUniqueOrThrow({ where: { id: legacy.id } })).nome,
    ).toBe(legacy.nome);
    const a = await s.create({ nome: `Secretaria ${nome}` }, randomUUID());
    profiles.push(a.id);
    const b = await s.create({ nome: `Secretária ${nome}` }, randomUUID());
    profiles.push(b.id);
    const other = await profile();
    await expect(
      s.update(other.id, { nome: a.nome, versao: 1 }, randomUUID()),
    ).rejects.toMatchObject({ code: "DUPLICADO" });
  });
  it("confirma impacto, preserva vínculos, INATIVO e Admin e restaura acesso", async () => {
    const s = await fixture();
    const p = await profile();
    const other = await profile();
    const regular = await user(),
      multiple = await user(),
      inactive = await user("INATIVO");
    for (const id of [regular.id, multiple.id, inactive.id, actorId])
      await link(id, p.id);
    await link(multiple.id, other.id);
    const permission = await db.permissao.create({
      data: { codigo: `test.${randomUUID()}` },
    });
    permissions.push(permission.id);
    await db.perfilPermissao.create({
      data: { perfilId: p.id, permissaoId: permission.id },
    });
    const auth = new PrismaAuthorizationRepository(db);
    const authorization = new AuthorizationService(
      new ResolveSessionAccessService(new PrismaSessionAccessRepository(db), {
        signInWithPassword: vi.fn(),
        signOutCurrent: vi.fn(),
        getClaims: async () => ({
          sub: regular.authUserId,
          email: regular.email,
          app_metadata: { funcionario_id: regular.funcionarioId },
        }),
      }),
      auth,
    );
    await expect(
      authorization.requirePermission(permission.codigo),
    ).resolves.toMatchObject({ usuarioId: regular.id });
    expect(await auth.findEffectivePermissionCodes(regular.id)).toContain(
      permission.codigo,
    );
    const preview = await s.preview(p.id, { ativo: false });
    expect(preview.usuarios).toHaveLength(4);
    expect(preview.usuarios[0]).not.toHaveProperty("perfis");
    expect(
      (await db.usuario.findUniqueOrThrow({ where: { id: regular.id } }))
        .status,
    ).toBe("ATIVO");
    await expect(
      s.changeStatus(
        p.id,
        { ativo: false, versao: 1, impacto: preview.impacto },
        randomUUID(),
      ),
    ).rejects.toThrow();
    await change(s, p.id, false);
    expect(
      (await db.usuario.findUniqueOrThrow({ where: { id: regular.id } }))
        .status,
    ).toBe("AGUARDANDO_ACESSO");
    expect(
      (await db.usuario.findUniqueOrThrow({ where: { id: multiple.id } }))
        .status,
    ).toBe("ATIVO");
    expect(await auth.findEffectivePermissionCodes(regular.id)).not.toContain(
      permission.codigo,
    );
    await expect(
      authorization.requirePermission(permission.codigo),
    ).rejects.toMatchObject({ code: "ACCESS_DENIED" });
    await change(s, p.id, true);
    expect(await auth.findEffectivePermissionCodes(regular.id)).toContain(
      permission.codigo,
    );
    await expect(
      authorization.requirePermission(permission.codigo),
    ).resolves.toMatchObject({ usuarioId: regular.id });
    expect(
      (await db.usuario.findUniqueOrThrow({ where: { id: regular.id } }))
        .status,
    ).toBe("ATIVO");
    for (const id of [inactive.id, actorId])
      expect(
        (await db.usuario.findUniqueOrThrow({ where: { id } })).status,
      ).toBe("INATIVO");
    expect(await db.usuarioPerfil.count({ where: { perfilId: p.id } })).toBe(4);
    expect(await db.perfilPermissao.count({ where: { perfilId: p.id } })).toBe(
      1,
    );
  });
  it("recusa prévia antiga quando a composição muda", async () => {
    const s = await fixture();
    const p = await profile();
    const preview = await s.preview(p.id, { ativo: false });
    await link((await user()).id, p.id);
    await expect(
      s.changeStatus(
        p.id,
        { ativo: false, versao: 1, confirmado: true, impacto: preview.impacto },
        randomUUID(),
      ),
    ).rejects.toMatchObject({ code: "IMPACTO_ALTERADO" });
    expect(
      (await db.perfil.findUniqueOrThrow({ where: { id: p.id } })).ativo,
    ).toBe(true);
  });
  it("duas inativações de perfis do mesmo usuário exigem renovar a segunda prévia", async () => {
    const s = await fixture();
    const a = await profile(),
      b = await profile(),
      u = await user();
    await link(u.id, a.id);
    await link(u.id, b.id);
    const previews = await Promise.all([
      s.preview(a.id, { ativo: false }),
      s.preview(b.id, { ativo: false }),
    ]);
    const results = await Promise.allSettled(
      previews.map((p) =>
        s.changeStatus(
          p.perfil.id,
          { ativo: false, versao: 1, confirmado: true, impacto: p.impacto },
          randomUUID(),
        ),
      ),
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const remaining = await db.perfil.findFirstOrThrow({
      where: { id: { in: [a.id, b.id] }, ativo: true },
    });
    await change(s, remaining.id, false);
    expect(
      (await db.usuario.findUniqueOrThrow({ where: { id: u.id } })).status,
    ).toBe("AGUARDANDO_ACESSO");
  });
  it("falha de auditoria desfaz perfil, status e versões", async () => {
    await fixture();
    const p = await profile(),
      u = await user();
    await link(u.id, p.id);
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
      change(service(failing as unknown as PrismaClient), p.id, false),
    ).rejects.toThrow("audit failure");
    expect(
      await db.perfil.findUniqueOrThrow({ where: { id: p.id } }),
    ).toMatchObject({ ativo: true, versao: 1 });
    expect(
      await db.usuario.findUniqueOrThrow({ where: { id: u.id } }),
    ).toMatchObject({ status: "ATIVO", versao: 1 });
  });
  it("coordena criação manual concorrente sem atribuir perfil já inativado", async () => {
    const s = await fixture();
    const p = await profile();
    const employee = await db.funcionario.create({
      data: createFuncionarioPessoaData(),
    });
    employees.push(employee.id);
    const authUserId = randomUUID();
    const preview = await s.preview(p.id, { ativo: false });
    const repo = new PrismaCriarUsuarioRepository(db);
    const results = await Promise.allSettled([
      s.changeStatus(
        p.id,
        { ativo: false, versao: 1, confirmado: true, impacto: preview.impacto },
        randomUUID(),
      ),
      repo.transaction((tx) =>
        tx.createUser({
          authUserId,
          funcionarioId: employee.id,
          email: `${authUserId}@example.test`,
          perfilId: p.id,
          status: "ATIVO",
          actorId,
          requestId: randomUUID(),
        }),
      ),
    ]);
    const created = await db.usuario.findUnique({ where: { authUserId } });
    if (created) users.push(created.id);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    if (created) {
      expect(
        (await db.perfil.findUniqueOrThrow({ where: { id: p.id } })).ativo,
      ).toBe(true);
      await change(s, p.id, false);
      expect(
        (await db.usuario.findUniqueOrThrow({ where: { id: created.id } }))
          .status,
      ).toBe("AGUARDANDO_ACESSO");
    }
  });
});
