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
