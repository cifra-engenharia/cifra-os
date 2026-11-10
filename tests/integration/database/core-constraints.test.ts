import { readdirSync } from "node:fs";
import { randomInt, randomUUID } from "node:crypto";
import {
  Prisma,
  StatusRedefinicaoSenha,
  StatusUsuario,
  TipoRedefinicaoSenha,
  TipoUsuario,
} from "@/generated/prisma/client";
import { prismaTest } from "@/core/database/prisma-test";
import { afterAll, afterEach, describe, expect, it } from "vitest";
import { createFuncionarioPessoaData } from "../funcionario-fixtures";

const TEST_PREFIX = "it-core-";

const expectedTables = [
  "_prisma_migrations",
  "estados",
  "cargos",
  "funcionarios",
  "vinculos_funcionarios",
  "movimentacoes_funcionarios",
  "usuarios",
  "perfis",
  "permissoes",
  "usuarios_perfis",
  "perfis_permissoes",
  "redefinicoes_senha",
  "auditorias",
  "importacoes_funcionarios",
  "itens_importacao_funcionarios",
  "clientes",
  "contratos",
  "cadastros_pendentes",
  "tentativas_cadastro_publico",
] as const;

const expectedMigrations = readdirSync(
  new URL("../../../prisma/migrations/", import.meta.url),
  { withFileTypes: true },
)
  .filter((entry) => entry.isDirectory() && /^\d+_/.test(entry.name))
  .map((entry) => entry.name)
  .sort();

const trackedIds = {
  redefinicoes: new Set<string>(),
  usuarios: new Set<string>(),
  funcionarios: new Set<string>(),
};

function uniqueDigits(length: 10 | 11): string {
  const minimum = 10 ** (length - 1);
  const maximum = 10 ** length;

  return randomInt(minimum, maximum).toString();
}

function uniqueEmail(label: string): string {
  return `${TEST_PREFIX}${label}-${randomUUID()}@cifraengenharia.com.br`;
}

async function expectPrismaError(
  operation: () => Promise<unknown>,
  expectedCode: "P2002" | "P2039",
  expectedMessageFragments: string[] = [],
): Promise<void> {
  let receivedError: unknown;

  try {
    await operation();
  } catch (error) {
    receivedError = error;
  }

  expect(receivedError).toBeInstanceOf(Prisma.PrismaClientKnownRequestError);
  const prismaError = receivedError as Prisma.PrismaClientKnownRequestError;

  expect(prismaError.code).toBe(expectedCode);

  for (const fragment of expectedMessageFragments) {
    expect(prismaError.message).toContain(fragment);
  }
}

async function createRegularUserFixture(): Promise<string> {
  const funcionarioId = randomUUID();
  const usuarioId = randomUUID();

  trackedIds.funcionarios.add(funcionarioId);
  trackedIds.usuarios.add(usuarioId);

  await prismaTest.funcionario.create({
    data: {
      ...createFuncionarioPessoaData(),
      id: funcionarioId,
      nome: `${TEST_PREFIX}funcionario-${funcionarioId}`,
      cpf: uniqueDigits(11),
    },
  });

  await prismaTest.usuario.create({
    data: {
      id: usuarioId,
      authUserId: randomUUID(),
      funcionarioId,
      email: uniqueEmail("usuario"),
      tipoUsuario: TipoUsuario.REGULAR,
      status: StatusUsuario.ATIVO,
    },
  });

  return usuarioId;
}

async function cleanupTrackedRecords(): Promise<void> {
  const redefinicaoIds = [...trackedIds.redefinicoes];
  const usuarioIds = [...trackedIds.usuarios];
  const funcionarioIds = [...trackedIds.funcionarios];

  if (
    redefinicaoIds.length === 0 &&
    usuarioIds.length === 0 &&
    funcionarioIds.length === 0
  ) {
    return;
  }

  if (redefinicaoIds.length > 0) {
    await prismaTest.redefinicaoSenha.deleteMany({
      where: { id: { in: redefinicaoIds } },
    });
  }

  if (usuarioIds.length > 0) {
    await prismaTest.usuario.deleteMany({
      where: { id: { in: usuarioIds } },
    });
  }

  if (funcionarioIds.length > 0) {
    await prismaTest.funcionario.deleteMany({
      where: { id: { in: funcionarioIds } },
    });
  }

  const [redefinicoesRestantes, usuariosRestantes, funcionariosRestantes] =
    await Promise.all([
      redefinicaoIds.length > 0
        ? prismaTest.redefinicaoSenha.count({
            where: { id: { in: redefinicaoIds } },
          })
        : Promise.resolve(0),
      usuarioIds.length > 0
        ? prismaTest.usuario.count({
            where: { id: { in: usuarioIds } },
          })
        : Promise.resolve(0),
      funcionarioIds.length > 0
        ? prismaTest.funcionario.count({
            where: { id: { in: funcionarioIds } },
          })
        : Promise.resolve(0),
    ]);

  expect(
    redefinicoesRestantes + usuariosRestantes + funcionariosRestantes,
  ).toBe(0);

  trackedIds.redefinicoes.clear();
  trackedIds.usuarios.clear();
  trackedIds.funcionarios.clear();
}

afterEach(async () => {
  await cleanupTrackedRecords();
});

afterAll(async () => {
  try {
    await cleanupTrackedRecords();
  } finally {
    await prismaTest.$disconnect();
  }
});

describe("constraints centrais do banco", () => {
  it("usa o schema test com as tabelas e migrations esperadas", async () => {
    const currentSchema = await prismaTest.$queryRaw<
      Array<{ current_schema: string }>
    >`SELECT current_schema() AS current_schema`;

    expect(currentSchema).toEqual([{ current_schema: "test" }]);

    const tables = await prismaTest.$queryRaw<Array<{ table_name: string }>>`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'test'
        AND table_type = 'BASE TABLE'
      ORDER BY table_name
    `;

    expect(tables.map(({ table_name }) => table_name)).toEqual(
      expect.arrayContaining([...expectedTables]),
    );

    const migrations = await prismaTest.$queryRaw<
      Array<{ migration_name: string }>
    >`
      SELECT migration_name
      FROM "test"."_prisma_migrations"
      WHERE finished_at IS NOT NULL
        AND rolled_back_at IS NULL
      ORDER BY migration_name
    `;

    expect(migrations.map(({ migration_name }) => migration_name)).toEqual(
      expectedMigrations,
    );
  });

  it("rejeita funcionário com CPF fora do padrão de 11 dígitos", async () => {
    const funcionarioId = randomUUID();

    trackedIds.funcionarios.add(funcionarioId);

    await expectPrismaError(
      () =>
        prismaTest.funcionario.create({
          data: {
            ...createFuncionarioPessoaData(),
            id: funcionarioId,
            nome: `${TEST_PREFIX}cpf-invalido-${funcionarioId}`,
            cpf: uniqueDigits(10),
          },
        }),
      "P2039",
      ["Code: `23514`", "ck_funcionarios_cpf"],
    );
  });

  it("rejeita usuário REGULAR sem funcionário", async () => {
    const usuarioId = randomUUID();

    trackedIds.usuarios.add(usuarioId);

    await expectPrismaError(
      () =>
        prismaTest.usuario.create({
          data: {
            id: usuarioId,
            authUserId: randomUUID(),
            email: uniqueEmail("regular-sem-funcionario"),
            tipoUsuario: TipoUsuario.REGULAR,
            status: StatusUsuario.AGUARDANDO_ACESSO,
          },
        }),
      "P2039",
      ["Code: `23514`", "ck_usuarios_tipo_funcionario"],
    );
  });

  it("rejeita uma segunda conta ADMIN com status ATIVO", async () => {
    const activeAdmin = await prismaTest.usuario.findFirst({
      where: {
        tipoUsuario: TipoUsuario.ADMIN,
        status: StatusUsuario.ATIVO,
      },
      select: { id: true },
    });

    if (!activeAdmin) {
      const firstAdminId = randomUUID();

      trackedIds.usuarios.add(firstAdminId);

      await prismaTest.usuario.create({
        data: {
          id: firstAdminId,
          authUserId: randomUUID(),
          email: uniqueEmail("admin-ativo-base"),
          tipoUsuario: TipoUsuario.ADMIN,
          status: StatusUsuario.ATIVO,
        },
      });
    }

    const secondAdminId = randomUUID();

    trackedIds.usuarios.add(secondAdminId);

    await expectPrismaError(
      () =>
        prismaTest.usuario.create({
          data: {
            id: secondAdminId,
            authUserId: randomUUID(),
            email: uniqueEmail("admin-ativo-duplicado"),
            tipoUsuario: TipoUsuario.ADMIN,
            status: StatusUsuario.ATIVO,
          },
        }),
      "P2002",
    );
  });

  it("rejeita uma segunda redefinição ATIVA para o mesmo usuário", async () => {
    const usuarioId = await createRegularUserFixture();
    const firstRedefinicaoId = randomUUID();
    const secondRedefinicaoId = randomUUID();

    trackedIds.redefinicoes.add(firstRedefinicaoId);
    trackedIds.redefinicoes.add(secondRedefinicaoId);

    const sharedData = {
      usuarioAlvoId: usuarioId,
      criadoPorUsuarioId: usuarioId,
      tipo: TipoRedefinicaoSenha.USUARIO_COMUM,
      status: StatusRedefinicaoSenha.ATIVA,
      expiraEm: new Date(Date.now() + 30 * 60 * 1_000),
    };

    await prismaTest.redefinicaoSenha.create({
      data: {
        id: firstRedefinicaoId,
        ...sharedData,
      },
    });

    await expectPrismaError(
      () =>
        prismaTest.redefinicaoSenha.create({
          data: {
            id: secondRedefinicaoId,
            ...sharedData,
          },
        }),
      "P2002",
    );
  });
});
