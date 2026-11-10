import { randomInt, randomUUID } from "node:crypto";

import { createRollbackTestDatabase } from "../admin-transfer-fixture";
const rollbackDatabase = createRollbackTestDatabase();
const prismaTest = rollbackDatabase.database;
import {
  CategoriaCargo,
  StatusUsuario,
  TipoUsuario,
} from "@/generated/prisma/client";
import { CargoError } from "@/modules/rh/cargos/cargos.errors";
import { PrismaCargoRepository } from "@/modules/rh/cargos/cargos.repository";
import { CargoService } from "@/modules/rh/cargos/cargos.service";
import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";
import { PrismaAuthorizationRepository } from "@/modules/auth/authorization/authorization.repository";
import { AuthorizationService } from "@/modules/auth/authorization/authorization.service";
import { PrismaSessionAccessRepository } from "@/modules/auth/session/session-access.repository";
import { ResolveSessionAccessService } from "@/modules/auth/session/session-access.service";
import type { SessionAuthGateway } from "@/modules/auth/session/session-auth.gateway";
import {
  beforeEach,
  afterAll,
  afterEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import {
  createFuncionarioPessoaData,
  createVinculoFuncionarioData,
} from "../funcionario-fixtures";

const testPrefix = `it-cargos-${randomUUID()}`;
const trackedCargoIds = new Set<string>();
const trackedEmployeeIds = new Set<string>();
const trackedUserIds = new Set<string>();
const trackedProfileIds = new Set<string>();
const service = new CargoService(new PrismaCargoRepository(prismaTest));

async function createEmployee(cargoId?: string) {
  const employee = await prismaTest.funcionario.create({
    data: {
      ...createFuncionarioPessoaData(),
      nome: `${testPrefix}-funcionario`,
      cpf: randomInt(10_000_000_000, 99_999_999_999).toString(),
    },
  });
  trackedEmployeeIds.add(employee.id);

  if (cargoId) {
    await prismaTest.vinculoFuncionario.create({
      data: {
        ...createVinculoFuncionarioData(),
        funcionarioId: employee.id,
        movimentacoes: {
          create: {
            cargoId,
            contratoId: null,
            inicioEm: new Date(),
            fimEm: null,
            origem: "MANUAL",
          },
        },
      },
    });
  }

  return employee;
}

async function createActor(tipoUsuario: TipoUsuario = TipoUsuario.REGULAR) {
  if (tipoUsuario === TipoUsuario.ADMIN) {
    await prismaTest.usuario.updateMany({
      where: { tipoUsuario: "ADMIN", status: "ATIVO" },
      data: { status: "INATIVO" },
    });
  }
  const employee =
    tipoUsuario === TipoUsuario.REGULAR ? await createEmployee() : null;
  const user = await prismaTest.usuario.create({
    data: {
      authUserId: randomUUID(),
      funcionarioId: employee?.id ?? null,
      email: `${randomUUID()}@cifraengenharia.com.br`,
      tipoUsuario,
      status: StatusUsuario.ATIVO,
    },
  });
  trackedUserIds.add(user.id);
  return user;
}

function createAuthorizationService(user: {
  authUserId: string;
  funcionarioId: string | null;
  email: string;
}) {
  const gateway: SessionAuthGateway = {
    signInWithPassword: vi.fn(),
    getClaims: vi.fn().mockResolvedValue({
      sub: user.authUserId,
      email: user.email,
      app_metadata: user.funcionarioId
        ? { funcionario_id: user.funcionarioId }
        : {},
    }),
    signOutCurrent: vi.fn().mockResolvedValue(undefined),
  };
  return new AuthorizationService(
    new ResolveSessionAccessService(
      new PrismaSessionAccessRepository(prismaTest),
      gateway,
    ),
    new PrismaAuthorizationRepository(prismaTest),
  );
}

async function grantCargoPermission(userId: string, permissionCode: string) {
  const permission = await prismaTest.permissao.findUniqueOrThrow({
    where: { codigo: permissionCode },
  });
  const profile = await prismaTest.perfil.create({
    data: { nome: `${testPrefix}-perfil-${randomUUID()}` },
  });
  trackedProfileIds.add(profile.id);
  await prismaTest.perfilPermissao.create({
    data: { perfilId: profile.id, permissaoId: permission.id },
  });
  await prismaTest.usuarioPerfil.create({
    data: { perfilId: profile.id, usuarioId: userId },
  });
}

async function createDirectCargo(input?: {
  name?: string;
  active?: boolean;
  category?: CategoriaCargo;
}) {
  const cargo = await prismaTest.cargo.create({
    data: {
      nome: input?.name ?? `${testPrefix}-${randomUUID()}`,
      categoria: input?.category ?? CategoriaCargo.OPERACIONAL,
      ativo: input?.active ?? true,
    },
  });
  trackedCargoIds.add(cargo.id);
  return cargo;
}

async function cleanupOwnRecords() {
  const cargoIds = [...trackedCargoIds];
  const userIds = [...trackedUserIds];
  const employeeIds = [...trackedEmployeeIds];
  const profileIds = [...trackedProfileIds];

  await prismaTest.auditoria.deleteMany({
    where: {
      OR: [
        ...(cargoIds.length > 0 ? [{ entidadeId: { in: cargoIds } }] : []),
        ...(userIds.length > 0 ? [{ usuarioId: { in: userIds } }] : []),
      ],
    },
  });
  if (profileIds.length > 0) {
    await prismaTest.perfilPermissao.deleteMany({
      where: { perfilId: { in: profileIds } },
    });
    await prismaTest.usuarioPerfil.deleteMany({
      where: { perfilId: { in: profileIds } },
    });
  }
  if (userIds.length > 0) {
    await prismaTest.usuario.deleteMany({ where: { id: { in: userIds } } });
  }
  if (employeeIds.length > 0) {
    await prismaTest.movimentacaoFuncionario.deleteMany({
      where: { vinculo: { funcionarioId: { in: employeeIds } } },
    });
    await prismaTest.vinculoFuncionario.deleteMany({
      where: { funcionarioId: { in: employeeIds } },
    });
    await prismaTest.funcionario.deleteMany({
      where: { id: { in: employeeIds } },
    });
  }
  if (cargoIds.length > 0) {
    await prismaTest.cargo.deleteMany({ where: { id: { in: cargoIds } } });
  }
  if (profileIds.length > 0) {
    await prismaTest.perfil.deleteMany({
      where: { id: { in: profileIds } },
    });
  }
  await prismaTest.cargo.deleteMany({
    where: { nome: { startsWith: testPrefix } },
  });

  trackedCargoIds.clear();
  trackedEmployeeIds.clear();
  trackedUserIds.clear();
  trackedProfileIds.clear();
}

beforeEach(() => rollbackDatabase.begin());
afterEach(async () => {
  try {
    await cleanupOwnRecords();
  } finally {
    await rollbackDatabase.rollback();
  }
});

afterAll(async () => {
  await prismaTest.$disconnect();
});

describe("módulo RH/DP — Cargos no schema test", () => {
  it("autoriza Admin e aplica as permissões existentes ao usuário regular", async () => {
    const admin = await createActor(TipoUsuario.ADMIN);
    const adminAuthorization = createAuthorizationService(admin);
    await expect(
      adminAuthorization.requirePermission("rh.cargos.inativar"),
    ).resolves.toMatchObject({ usuarioId: admin.id, tipoUsuario: "ADMIN" });

    const regular = await createActor();
    await grantCargoPermission(regular.id, "rh.cargos.visualizar");
    const regularAuthorization = createAuthorizationService(regular);
    await expect(
      regularAuthorization.requirePermission("rh.cargos.visualizar"),
    ).resolves.toMatchObject({ usuarioId: regular.id });
    await expect(
      regularAuthorization.requirePermission("rh.cargos.criar"),
    ).rejects.toEqual(new AuthorizationError("ACCESS_DENIED"));
  });

  it("bloqueia usuário sem permissão sem expor detalhes internos", async () => {
    const regular = await createActor();
    const authorization = createAuthorizationService(regular);
    let captured: unknown;

    try {
      await authorization.requirePermission("rh.cargos.visualizar");
    } catch (error) {
      captured = error;
    }

    expect(captured).toEqual(new AuthorizationError("ACCESS_DENIED"));
    expect(JSON.stringify(captured)).not.toContain(regular.id);
    expect(JSON.stringify(captured)).not.toContain(regular.authUserId);
  });

  it("lista por busca, status e paginação determinística", async () => {
    const searchPrefix = `${testPrefix}-paginacao`;
    for (let index = 0; index < 12; index += 1) {
      await createDirectCargo({ name: `${searchPrefix}-${index}` });
    }
    await createDirectCargo({ name: `${searchPrefix}-inativo`, active: false });

    const firstPage = await service.list({
      busca: searchPrefix.toUpperCase(),
      status: "ATIVO",
      pagina: 1,
    });
    const secondPage = await service.list({
      busca: searchPrefix,
      status: "ATIVO",
      pagina: 2,
    });

    expect(firstPage.total).toBe(12);
    expect(firstPage.items).toHaveLength(10);
    expect(secondPage.items).toHaveLength(2);
    expect(secondPage.totalPages).toBe(2);
    expect(
      [...firstPage.items, ...secondPage.items].every((cargo) => cargo.ativo),
    ).toBe(true);
  });

  it("cria, edita, inativa e reativa com auditoria transacional", async () => {
    const actor = await createActor();
    const context = {
      usuarioId: actor.id,
      requestId: randomUUID(),
    };
    const created = await service.create(
      {
        nome: `  ${testPrefix}   Gerente de Obras  `,
        categoria: CategoriaCargo.GERENCIA,
      },
      context,
    );
    trackedCargoIds.add(created.id);
    expect(created.nome).toBe(`${testPrefix} Gerente de Obras`);

    await expect(
      service.create(
        {
          nome: `${testPrefix} gerente de obras`,
          categoria: CategoriaCargo.OPERACIONAL,
        },
        { ...context, requestId: randomUUID() },
      ),
    ).rejects.toEqual(new CargoError("CARGO_NOME_DUPLICADO"));

    const updated = await service.update(
      {
        id: created.id,
        nome: `${testPrefix} Diretor de Obras`,
        categoria: CategoriaCargo.DIRETORIA,
        versao: created.versao,
      },
      { ...context, requestId: randomUUID() },
    );
    const linkedEmployee = await createEmployee(updated.id);
    const inactive = await service.inactivate(
      { id: updated.id, versao: updated.versao },
      { ...context, requestId: randomUUID() },
    );
    expect(inactive.ativo).toBe(false);
    await expect(
      service.requireActiveForAssignment(inactive.id),
    ).rejects.toEqual(new CargoError("CARGO_INATIVO"));
    await expect(
      prismaTest.movimentacaoFuncionario.findFirst({
        where: {
          vinculo: { funcionarioId: linkedEmployee.id },
          fimEm: null,
        },
      }),
    ).resolves.toMatchObject({ cargoId: inactive.id });
    await expect(
      prismaTest.$transaction((tx) =>
        tx.cargo.delete({ where: { id: inactive.id } }),
      ),
    ).rejects.toBeDefined();

    const reactivated = await service.reactivate(
      { id: inactive.id, versao: inactive.versao },
      { ...context, requestId: randomUUID() },
    );
    expect(reactivated).toMatchObject({ ativo: true, versao: 4 });

    const audits = await prismaTest.auditoria.findMany({
      where: { entidade: "CARGO", entidadeId: created.id },
      orderBy: { createdAt: "asc" },
    });
    expect(audits.map((audit) => audit.acao)).toEqual([
      "CRIACAO",
      "ATUALIZACAO",
      "INATIVACAO",
      "REATIVACAO",
    ]);
    expect(audits.every((audit) => audit.usuarioId === actor.id)).toBe(true);
  });

  it("desfaz a criação quando a auditoria falha", async () => {
    const name = `${testPrefix}-rollback`;

    await expect(
      service.create(
        { nome: name, categoria: CategoriaCargo.OUTRO },
        { usuarioId: randomUUID(), requestId: randomUUID() },
      ),
    ).rejects.toBeDefined();
    await expect(
      prismaTest.cargo.count({ where: { nome: name } }),
    ).resolves.toBe(0);
  });
});
