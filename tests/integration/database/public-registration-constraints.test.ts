import { randomInt, randomUUID } from "node:crypto";
import { prismaTest } from "@/core/database/prisma-test";
import {
  CodigoFalhaCadastroPendente,
  Prisma,
  ResultadoTentativaCadastroPublico,
  StatusCadastroPendente,
  TipoUsuario,
} from "@/generated/prisma/client";
import { beforeAll, afterAll, afterEach, describe, expect, it } from "vitest";

let initialUsers = 0;
let initialAdmins = 0;
beforeAll(async () => {
  initialUsers = await prismaTest.usuario.count();
  initialAdmins = await prismaTest.usuario.count({
    where: { tipoUsuario: "ADMIN" },
  });
});
import { createFuncionarioPessoaData } from "../funcionario-fixtures";

const TEST_PREFIX = "it-cadastro-publico-";
const VALID_HMAC = "a".repeat(64);

const trackedIds = {
  cadastrosPendentes: new Set<string>(),
  tentativas: new Set<string>(),
  funcionarios: new Set<string>(),
};

function uniqueCpf(): string {
  return randomInt(10_000_000_000, 100_000_000_000).toString();
}

function uniqueEmail(label: string): string {
  return `${TEST_PREFIX}${label}-${randomUUID()}@cifraengenharia.com.br`;
}

async function createFuncionario(): Promise<string> {
  const funcionarioId = randomUUID();

  trackedIds.funcionarios.add(funcionarioId);

  await prismaTest.funcionario.create({
    data: {
      ...createFuncionarioPessoaData(),
      id: funcionarioId,
      nome: `${TEST_PREFIX}${funcionarioId}`,
      cpf: uniqueCpf(),
    },
  });

  return funcionarioId;
}

async function createPendingRegistration(input?: {
  funcionarioId?: string;
  email?: string;
}): Promise<{
  id: string;
  funcionarioId: string;
  email: string;
}> {
  const id = randomUUID();
  const funcionarioId = input?.funcionarioId ?? (await createFuncionario());
  const email = input?.email ?? uniqueEmail("pendente");

  trackedIds.cadastrosPendentes.add(id);

  await prismaTest.cadastroPendente.create({
    data: {
      id,
      funcionarioId,
      email,
    },
  });

  return { id, funcionarioId, email };
}

async function expectPrismaError(
  operation: () => Promise<unknown>,
  expectedCode: "P2002" | "P2003" | "P2039",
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

async function cleanupTrackedRecords(): Promise<void> {
  const cadastroIds = [...trackedIds.cadastrosPendentes];
  const tentativaIds = [...trackedIds.tentativas];
  const funcionarioIds = [...trackedIds.funcionarios];

  if (cadastroIds.length > 0) {
    await prismaTest.cadastroPendente.deleteMany({
      where: { id: { in: cadastroIds } },
    });
  }

  if (tentativaIds.length > 0) {
    await prismaTest.tentativaCadastroPublico.deleteMany({
      where: { id: { in: tentativaIds } },
    });
  }

  if (funcionarioIds.length > 0) {
    await prismaTest.funcionario.deleteMany({
      where: { id: { in: funcionarioIds } },
    });
  }

  const [cadastrosRestantes, tentativasRestantes, funcionariosRestantes] =
    await Promise.all([
      cadastroIds.length > 0
        ? prismaTest.cadastroPendente.count({
            where: { id: { in: cadastroIds } },
          })
        : Promise.resolve(0),
      tentativaIds.length > 0
        ? prismaTest.tentativaCadastroPublico.count({
            where: { id: { in: tentativaIds } },
          })
        : Promise.resolve(0),
      funcionarioIds.length > 0
        ? prismaTest.funcionario.count({
            where: { id: { in: funcionarioIds } },
          })
        : Promise.resolve(0),
    ]);

  expect(cadastrosRestantes + tentativasRestantes + funcionariosRestantes).toBe(
    0,
  );

  trackedIds.cadastrosPendentes.clear();
  trackedIds.tentativas.clear();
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

describe("estrutura do cadastro público", () => {
  it("possui migration, enums, tabelas e RLS sem policies", async () => {
    const migration = await prismaTest.$queryRaw<
      Array<{ migration_name: string }>
    >`
      SELECT migration_name
      FROM "test"."_prisma_migrations"
      WHERE migration_name = '0003_cadastro_publico'
        AND finished_at IS NOT NULL
        AND rolled_back_at IS NULL
    `;

    expect(migration).toEqual([{ migration_name: "0003_cadastro_publico" }]);

    const tables = await prismaTest.$queryRaw<Array<{ table_name: string }>>`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'test'
        AND table_name IN (
          'cadastros_pendentes',
          'tentativas_cadastro_publico'
        )
      ORDER BY table_name
    `;

    expect(tables.map(({ table_name }) => table_name)).toEqual([
      "cadastros_pendentes",
      "tentativas_cadastro_publico",
    ]);

    const enumValues = await prismaTest.$queryRaw<
      Array<{ enum_name: string; enum_value: string }>
    >`
      SELECT type.typname AS enum_name, enum.enumlabel AS enum_value
      FROM pg_type AS type
      INNER JOIN pg_enum AS enum ON enum.enumtypid = type.oid
      INNER JOIN pg_namespace AS namespace ON namespace.oid = type.typnamespace
      WHERE namespace.nspname = 'test'
        AND type.typname IN (
          'StatusCadastroPendente',
          'CodigoFalhaCadastroPendente',
          'ResultadoTentativaCadastroPublico'
        )
      ORDER BY type.typname, enum.enumsortorder
    `;

    expect(enumValues).toEqual(
      expect.arrayContaining([
        {
          enum_name: "StatusCadastroPendente",
          enum_value: "PENDENTE",
        },
        {
          enum_name: "StatusCadastroPendente",
          enum_value: "CONFIRMADO",
        },
        {
          enum_name: "StatusCadastroPendente",
          enum_value: "EXPIRADO",
        },
        { enum_name: "StatusCadastroPendente", enum_value: "FALHA" },
        {
          enum_name: "CodigoFalhaCadastroPendente",
          enum_value: "AUTH_SIGNUP_FALHOU",
        },
        {
          enum_name: "CodigoFalhaCadastroPendente",
          enum_value: "APP_METADATA_FALHOU",
        },
        {
          enum_name: "CodigoFalhaCadastroPendente",
          enum_value: "COMPENSACAO_AUTH_FALHOU",
        },
        {
          enum_name: "ResultadoTentativaCadastroPublico",
          enum_value: "PERMITIDA",
        },
        {
          enum_name: "ResultadoTentativaCadastroPublico",
          enum_value: "BLOQUEADA_LIMITE_IP",
        },
        {
          enum_name: "ResultadoTentativaCadastroPublico",
          enum_value: "BLOQUEADA_LIMITE_CPF",
        },
        {
          enum_name: "ResultadoTentativaCadastroPublico",
          enum_value: "BLOQUEADA_LIMITE_IP_E_CPF",
        },
      ]),
    );

    const rls = await prismaTest.$queryRaw<
      Array<{ table_name: string; rls_enabled: boolean }>
    >`
      SELECT class.relname AS table_name, class.relrowsecurity AS rls_enabled
      FROM pg_class AS class
      INNER JOIN pg_namespace AS namespace ON namespace.oid = class.relnamespace
      WHERE namespace.nspname = 'test'
        AND class.relname IN (
          'cadastros_pendentes',
          'tentativas_cadastro_publico'
        )
      ORDER BY class.relname
    `;

    expect(rls).toEqual([
      { table_name: "cadastros_pendentes", rls_enabled: true },
      { table_name: "tentativas_cadastro_publico", rls_enabled: true },
    ]);

    const policies = await prismaTest.$queryRaw<Array<{ policyname: string }>>`
      SELECT policyname
      FROM pg_policies
      WHERE schemaname = 'test'
        AND tablename IN (
          'cadastros_pendentes',
          'tentativas_cadastro_publico'
        )
    `;

    expect(policies).toEqual([]);
  });
});

describe("constraints de cadastros pendentes", () => {
  it("rejeita e-mail fora do domínio corporativo", async () => {
    const funcionarioId = await createFuncionario();
    const cadastroId = randomUUID();

    trackedIds.cadastrosPendentes.add(cadastroId);

    await expectPrismaError(
      () =>
        prismaTest.cadastroPendente.create({
          data: {
            id: cadastroId,
            funcionarioId,
            email: `${TEST_PREFIX}${randomUUID()}@example.com`,
          },
        }),
      "P2039",
      ["Code: `23514`", "ck_cadastros_pendentes_email_corporativo"],
    );
  });

  it("rejeita e-mail que não esteja em lowercase", async () => {
    const funcionarioId = await createFuncionario();
    const cadastroId = randomUUID();

    trackedIds.cadastrosPendentes.add(cadastroId);

    await expectPrismaError(
      () =>
        prismaTest.cadastroPendente.create({
          data: {
            id: cadastroId,
            funcionarioId,
            email: `IT-${randomUUID()}@cifraengenharia.com.br`,
          },
        }),
      "P2039",
      ["Code: `23514`", "ck_cadastros_pendentes_email_lowercase"],
    );
  });

  it("rejeita expiração que não seja posterior à criação", async () => {
    const funcionarioId = await createFuncionario();
    const cadastroId = randomUUID();
    const createdAt = new Date();

    trackedIds.cadastrosPendentes.add(cadastroId);

    await expectPrismaError(
      () =>
        prismaTest.cadastroPendente.create({
          data: {
            id: cadastroId,
            funcionarioId,
            email: uniqueEmail("expiracao-invalida"),
            createdAt,
            expiraEm: createdAt,
          },
        }),
      "P2039",
      ["Code: `23514`", "ck_cadastros_pendentes_expiracao"],
    );
  });

  it("rejeita mais de três reenvios na janela", async () => {
    const funcionarioId = await createFuncionario();
    const cadastroId = randomUUID();
    const now = new Date();

    trackedIds.cadastrosPendentes.add(cadastroId);

    await expectPrismaError(
      () =>
        prismaTest.cadastroPendente.create({
          data: {
            id: cadastroId,
            funcionarioId,
            email: uniqueEmail("reenvios-excedidos"),
            reenviosNaJanela: 4,
            janelaReenviosIniciadaEm: now,
            ultimoReenvioEm: now,
          },
        }),
      "P2039",
      ["Code: `23514`"],
    );
  });

  it("rejeita janela de reenvios inconsistente", async () => {
    const funcionarioId = await createFuncionario();
    const cadastroId = randomUUID();

    trackedIds.cadastrosPendentes.add(cadastroId);

    await expectPrismaError(
      () =>
        prismaTest.cadastroPendente.create({
          data: {
            id: cadastroId,
            funcionarioId,
            email: uniqueEmail("janela-inconsistente"),
            reenviosNaJanela: 1,
          },
        }),
      "P2039",
      ["Code: `23514`", "ck_cadastros_pendentes_janela_reenvios"],
    );
  });

  it.each([
    {
      label: "PENDENTE com dados de falha",
      data: {
        status: StatusCadastroPendente.PENDENTE,
        falhaEm: new Date(),
        codigoFalha: CodigoFalhaCadastroPendente.AUTH_SIGNUP_FALHOU,
      },
    },
    {
      label: "CONFIRMADO sem timestamp de confirmação",
      data: {
        status: StatusCadastroPendente.CONFIRMADO,
        authUserId: randomUUID(),
      },
    },
    {
      label: "EXPIRADO sem timestamp de expiração",
      data: {
        status: StatusCadastroPendente.EXPIRADO,
      },
    },
    {
      label: "FALHA sem timestamp e código",
      data: {
        status: StatusCadastroPendente.FALHA,
      },
    },
  ])("rejeita estado incompatível: $label", async ({ data }) => {
    const funcionarioId = await createFuncionario();
    const cadastroId = randomUUID();

    trackedIds.cadastrosPendentes.add(cadastroId);

    await expectPrismaError(
      () =>
        prismaTest.cadastroPendente.create({
          data: {
            id: cadastroId,
            funcionarioId,
            email: uniqueEmail("status-incompativel"),
            ...data,
          },
        }),
      "P2039",
      ["Code: `23514`", "ck_cadastros_pendentes_status"],
    );
  });

  it("rejeita duas pendências para o mesmo funcionário", async () => {
    const first = await createPendingRegistration();
    const secondId = randomUUID();

    trackedIds.cadastrosPendentes.add(secondId);

    await expectPrismaError(
      () =>
        prismaTest.cadastroPendente.create({
          data: {
            id: secondId,
            funcionarioId: first.funcionarioId,
            email: uniqueEmail("funcionario-duplicado"),
          },
        }),
      "P2002",
    );
  });

  it("rejeita o mesmo e-mail em duas pendências", async () => {
    const email = uniqueEmail("email-duplicado");

    await createPendingRegistration({ email });

    const secondFuncionarioId = await createFuncionario();
    const secondId = randomUUID();

    trackedIds.cadastrosPendentes.add(secondId);

    await expectPrismaError(
      () =>
        prismaTest.cadastroPendente.create({
          data: {
            id: secondId,
            funcionarioId: secondFuncionarioId,
            email,
          },
        }),
      "P2002",
    );
  });

  it("permite múltiplos registros históricos terminalizados", async () => {
    const funcionarioId = await createFuncionario();
    const email = uniqueEmail("historico");
    const expiredId = randomUUID();
    const failedId = randomUUID();
    const createdAt = new Date(Date.now() - 48 * 60 * 60 * 1_000);
    const expiraEm = new Date(Date.now() - 24 * 60 * 60 * 1_000);
    const statusAt = new Date();

    trackedIds.cadastrosPendentes.add(expiredId);
    trackedIds.cadastrosPendentes.add(failedId);

    await prismaTest.cadastroPendente.createMany({
      data: [
        {
          id: expiredId,
          funcionarioId,
          email,
          status: StatusCadastroPendente.EXPIRADO,
          createdAt,
          updatedAt: statusAt,
          expiraEm,
          expiradoEm: statusAt,
        },
        {
          id: failedId,
          funcionarioId,
          email,
          status: StatusCadastroPendente.FALHA,
          createdAt,
          updatedAt: statusAt,
          expiraEm,
          falhaEm: statusAt,
          codigoFalha: CodigoFalhaCadastroPendente.AUTH_SIGNUP_FALHOU,
        },
      ],
    });

    const count = await prismaTest.cadastroPendente.count({
      where: { id: { in: [expiredId, failedId] } },
    });

    expect(count).toBe(2);
  });

  it("rejeita auth_user_id duplicado", async () => {
    const authUserId = randomUUID();
    const firstFuncionarioId = await createFuncionario();
    const secondFuncionarioId = await createFuncionario();
    const firstId = randomUUID();
    const secondId = randomUUID();
    const now = new Date();

    trackedIds.cadastrosPendentes.add(firstId);
    trackedIds.cadastrosPendentes.add(secondId);

    await prismaTest.cadastroPendente.create({
      data: {
        id: firstId,
        funcionarioId: firstFuncionarioId,
        authUserId,
        email: uniqueEmail("auth-user-base"),
        status: StatusCadastroPendente.CONFIRMADO,
        confirmadoEm: now,
      },
    });

    await expectPrismaError(
      () =>
        prismaTest.cadastroPendente.create({
          data: {
            id: secondId,
            funcionarioId: secondFuncionarioId,
            authUserId,
            email: uniqueEmail("auth-user-duplicado"),
            status: StatusCadastroPendente.CONFIRMADO,
            confirmadoEm: now,
          },
        }),
      "P2002",
    );
  });

  it("bloqueia a exclusão do funcionário referenciado", async () => {
    const pending = await createPendingRegistration();

    await expectPrismaError(
      () =>
        prismaTest.funcionario.delete({
          where: { id: pending.funcionarioId },
        }),
      "P2003",
    );
  });
});

describe("constraints das tentativas de cadastro público", () => {
  it.each([
    {
      label: "IP",
      ipHmac: "192.0.2.10",
      cpfHmac: VALID_HMAC,
      constraint: "ck_tentativas_cadastro_ip_hmac",
    },
    {
      label: "CPF",
      ipHmac: VALID_HMAC,
      cpfHmac: "12345678901",
      constraint: "ck_tentativas_cadastro_cpf_hmac",
    },
  ])("rejeita HMAC inválido de $label", async (fixture) => {
    const tentativaId = randomUUID();

    trackedIds.tentativas.add(tentativaId);

    await expectPrismaError(
      () =>
        prismaTest.tentativaCadastroPublico.create({
          data: {
            id: tentativaId,
            ipHmac: fixture.ipHmac,
            cpfHmac: fixture.cpfHmac,
            requestId: randomUUID(),
            resultado: ResultadoTentativaCadastroPublico.PERMITIDA,
          },
        }),
      "P2039",
      ["Code: `23514`", fixture.constraint],
    );
  });

  it("rejeita request_id duplicado", async () => {
    const requestId = randomUUID();
    const firstId = randomUUID();
    const secondId = randomUUID();

    trackedIds.tentativas.add(firstId);
    trackedIds.tentativas.add(secondId);

    await prismaTest.tentativaCadastroPublico.create({
      data: {
        id: firstId,
        ipHmac: VALID_HMAC,
        cpfHmac: "b".repeat(64),
        requestId,
        resultado: ResultadoTentativaCadastroPublico.PERMITIDA,
      },
    });

    await expectPrismaError(
      () =>
        prismaTest.tentativaCadastroPublico.create({
          data: {
            id: secondId,
            ipHmac: "c".repeat(64),
            cpfHmac: "d".repeat(64),
            requestId,
            resultado: ResultadoTentativaCadastroPublico.PERMITIDA,
          },
        }),
      "P2002",
    );
  });

  it("não cria usuários nem conta Admin", async () => {
    const [userCount, adminCount] = await Promise.all([
      prismaTest.usuario.count(),
      prismaTest.usuario.count({
        where: { tipoUsuario: TipoUsuario.ADMIN },
      }),
    ]);

    expect(userCount).toBe(initialUsers);
    expect(adminCount).toBe(initialAdmins);
  });
});
