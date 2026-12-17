import { prismaTest } from "@/core/database/prisma-test";
import { beforeEach, afterAll, describe, expect, it } from "vitest";

let initialUsers = 0;
let initialActiveAdmins = 0;
beforeEach(async () => {
  initialUsers = await prismaTest.usuario.count();
  initialActiveAdmins = await prismaTest.usuario.count({
    where: { tipoUsuario: "ADMIN", status: "ATIVO" },
  });
});
import {
  estados,
  perfis,
  permissoes,
  runSeed,
} from "../../../prisma/seed-core";

const expectedProfileNames = perfis.map(({ nome }) => nome).sort();
const expectedProfilePermissionCount = perfis.reduce(
  (total, perfil) => total + perfil.permissoes.length,
  0,
);
const expectedAdminPermissionCodes = [
  "admin.dashboard.visualizar",
  "admin.usuarios.visualizar",
  "admin.usuarios.criar",
  "admin.usuarios.editar",
  "admin.usuarios.alterar_status",
  "admin.usuarios.gerenciar_perfis",
  "admin.usuarios.redefinir_senha",
  "admin.usuarios.redefinir_senha_admin",
  "admin.perfis.visualizar",
  "admin.perfis.gerenciar",
  "admin.perfis.alterar_status",
  "admin.perfis.gerenciar_permissoes",
  "admin.auditoria.gerenciar",
  "admin.pendencias.visualizar",
  "admin.pendencias.resolver",
  "admin.configuracoes.visualizar",
  "admin.configuracoes.editar",
  "admin.configuracoes.seguranca",
  "admin.secrets.gerenciar",
].sort();

async function getCatalogCounts(): Promise<{
  estados: number;
  permissoes: number;
  perfis: number;
  vinculosPerfilPermissao: number;
}> {
  const [estadoCount, permissaoCount, perfilCount, perfilPermissaoCount] =
    await Promise.all([
      prismaTest.estado.count(),
      prismaTest.permissao.count(),
      prismaTest.perfil.count(),
      prismaTest.perfilPermissao.count(),
    ]);

  return {
    estados: estadoCount,
    permissoes: permissaoCount,
    perfis: perfilCount,
    vinculosPerfilPermissao: perfilPermissaoCount,
  };
}

afterAll(async () => {
  await prismaTest.$disconnect();
});

describe("seed de referência", () => {
  it("usa exclusivamente o schema test", async () => {
    const result = await prismaTest.$queryRaw<
      Array<{ current_schema: string }>
    >`SELECT current_schema() AS current_schema`;

    expect(result).toEqual([{ current_schema: "test" }]);
  });

  it("contém exatamente as 27 unidades federativas esperadas", async () => {
    const databaseStates = await prismaTest.estado.findMany({
      select: {
        uf: true,
        nome: true,
        codigoIbge: true,
      },
      orderBy: { uf: "asc" },
    });
    const expectedStates = [...estados].sort((left, right) =>
      left.uf.localeCompare(right.uf),
    );

    expect(databaseStates).toHaveLength(27);
    expect(databaseStates).toEqual(expectedStates);
    expect(databaseStates).toEqual(
      expect.arrayContaining([
        { nome: "Pernambuco", uf: "PE", codigoIbge: "26" },
        { nome: "Alagoas", uf: "AL", codigoIbge: "27" },
        { nome: "Distrito Federal", uf: "DF", codigoIbge: "53" },
      ]),
    );
  });

  it("contém todos os perfis iniciais", async () => {
    const databaseProfiles = await prismaTest.perfil.findMany({
      where: {
        nome: { in: expectedProfileNames },
      },
      select: { nome: true },
      orderBy: { nome: "asc" },
    });

    expect(databaseProfiles.map(({ nome }) => nome)).toEqual(
      expectedProfileNames,
    );
  });

  it("contém todo o catálogo administrativo oficial", async () => {
    const databasePermissions = await prismaTest.permissao.findMany({
      where: { codigo: { startsWith: "admin." } },
      select: { codigo: true },
      orderBy: { codigo: "asc" },
    });

    expect(databasePermissions.map(({ codigo }) => codigo)).toEqual(
      expect.arrayContaining(expectedAdminPermissionCodes),
    );
  });

  it("limita Recuperação do Admin à permissão esperada", async () => {
    const profile = await prismaTest.perfil.findUniqueOrThrow({
      where: { nome: "Recuperação do Admin" },
      select: {
        permissoes: {
          select: {
            permissao: {
              select: { codigo: true },
            },
          },
        },
      },
    });
    const permissionCodes = profile.permissoes
      .map(({ permissao }) => permissao.codigo)
      .sort();

    expect(permissionCodes).toEqual(["admin.usuarios.redefinir_senha_admin"]);
  });

  it("limita Auditoria de Licitações à permissão esperada", async () => {
    const profile = await prismaTest.perfil.findUniqueOrThrow({
      where: { nome: "Auditoria de Licitações" },
      select: {
        permissoes: {
          select: {
            permissao: {
              select: { codigo: true },
            },
          },
        },
      },
    });
    const permissionCodes = profile.permissoes
      .map(({ permissao }) => permissao.codigo)
      .sort();

    expect(permissionCodes).toEqual(["auditoria.visualizar_licitacoes"]);
  });

  it("vincula Auditoria Administrativa ao catálogo oficial", async () => {
    const profile = await prismaTest.perfil.findUniqueOrThrow({
      where: { nome: "Auditoria Administrativa" },
      select: {
        permissoes: {
          select: {
            permissao: {
              select: { codigo: true },
            },
          },
        },
      },
    });

    expect(profile.permissoes.map(({ permissao }) => permissao.codigo)).toEqual(
      ["admin.auditoria.gerenciar"],
    );
  });

  it("não cria usuários nem conta Admin", async () => {
    await runSeed(prismaTest);
    const [userCount, activeAdminCount] = await Promise.all([
      prismaTest.usuario.count(),
      prismaTest.usuario.count({
        where: {
          tipoUsuario: "ADMIN",
          status: "ATIVO",
        },
      }),
    ]);

    expect(userCount).toBe(initialUsers);
    expect(activeAdminCount).toBe(initialActiveAdmins);
  });

  it("permanece idempotente sem criar duplicidades", async () => {
    // Establish the seed baseline before checking a second application.
    await runSeed(prismaTest);
    const before = await getCatalogCounts();

    await runSeed(prismaTest);

    const after = await getCatalogCounts();
    const [databaseStates, databasePermissions, databaseProfiles, links] =
      await Promise.all([
        prismaTest.estado.findMany({ select: { uf: true } }),
        prismaTest.permissao.findMany({ select: { codigo: true } }),
        prismaTest.perfil.findMany({ select: { nome: true } }),
        prismaTest.perfilPermissao.findMany({
          select: {
            perfilId: true,
            permissaoId: true,
          },
        }),
      ]);

    expect(after).toEqual(before);
    // A base test também pode conter perfis próprios. A contagem global
    // acima continua detectando inclusões na segunda execução do seed.
    const oficiais = await prismaTest.perfil.findMany({
      where: { nome: { in: expectedProfileNames } },
      select: {
        nome: true,
        permissoes: { select: { permissao: { select: { codigo: true } } } },
      },
    });
    for (const perfil of perfis) {
      const encontrado = oficiais.find((p) => p.nome === perfil.nome);
      expect(
        encontrado?.permissoes.map((p) => p.permissao.codigo).sort(),
      ).toEqual([...perfil.permissoes].sort());
    }
    expect({
      ...after,
      perfis: oficiais.length,
      vinculosPerfilPermissao: oficiais.reduce(
        (n, p) => n + p.permissoes.length,
        0,
      ),
    }).toEqual({
      estados: estados.length,
      permissoes: permissoes.length,
      perfis: perfis.length,
      vinculosPerfilPermissao: expectedProfilePermissionCount,
    });
    expect(new Set(databaseStates.map(({ uf }) => uf)).size).toBe(
      databaseStates.length,
    );
    expect(new Set(databasePermissions.map(({ codigo }) => codigo)).size).toBe(
      databasePermissions.length,
    );
    expect(new Set(databaseProfiles.map(({ nome }) => nome)).size).toBe(
      databaseProfiles.length,
    );
    expect(
      new Set(
        links.map(({ perfilId, permissaoId }) => `${perfilId}:${permissaoId}`),
      ).size,
    ).toBe(links.length);
  });
});
