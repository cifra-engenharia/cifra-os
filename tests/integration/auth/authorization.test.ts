import { randomInt, randomUUID } from "node:crypto";

import { createRollbackTestDatabase } from "../admin-transfer-fixture";
import { StatusUsuario, TipoUsuario } from "@/generated/prisma/client";
import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";
import { PrismaAuthorizationRepository } from "@/modules/auth/authorization/authorization.repository";
import { AuthorizationService } from "@/modules/auth/authorization/authorization.service";
import { PrismaSessionAccessRepository } from "@/modules/auth/session/session-access.repository";
import { ResolveSessionAccessService } from "@/modules/auth/session/session-access.service";
import type {
  SessionAuthGateway,
  SessionClaims,
} from "@/modules/auth/session/session-auth.gateway";
import {
  beforeEach,
  afterAll,
  afterEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { createFuncionarioPessoaData } from "../funcionario-fixtures";
const rollbackDatabase = createRollbackTestDatabase({ isolateAdmin: true });
const prismaTest = rollbackDatabase.database;
beforeEach(() => rollbackDatabase.begin());

const trackedUserIds = new Set<string>();
const trackedEmployeeIds = new Set<string>();
const trackedProfileIds = new Set<string>();
const trackedPermissionIds = new Set<string>();

function uniqueValue(prefix: string): string {
  return `${prefix}-${randomUUID()}`;
}

async function createEmployee() {
  const employee = await prismaTest.funcionario.create({
    data: {
      ...createFuncionarioPessoaData(),
      nome: "Funcionário Autorização Integração",
      cpf: randomInt(10_000_000_000, 99_999_999_999).toString(),
    },
  });
  trackedEmployeeIds.add(employee.id);
  return employee;
}

async function createUser(input: {
  tipoUsuario?: TipoUsuario;
  status?: StatusUsuario;
}) {
  const tipoUsuario = input.tipoUsuario ?? TipoUsuario.REGULAR;
  const funcionario =
    tipoUsuario === TipoUsuario.REGULAR ? await createEmployee() : null;
  const user = await prismaTest.usuario.create({
    data: {
      authUserId: randomUUID(),
      funcionarioId: funcionario?.id ?? null,
      email: `${uniqueValue("it-authorization")}@cifraengenharia.com.br`,
      tipoUsuario,
      status: input.status ?? StatusUsuario.ATIVO,
    },
  });
  trackedUserIds.add(user.id);
  return user;
}

async function createProfile(active = true) {
  const profile = await prismaTest.perfil.create({
    data: {
      nome: uniqueValue("it-authorization-profile"),
      ativo: active,
    },
  });
  trackedProfileIds.add(profile.id);
  return profile;
}

async function createPermission() {
  const permission = await prismaTest.permissao.create({
    data: {
      codigo: uniqueValue("it.authorization.permission"),
    },
  });
  trackedPermissionIds.add(permission.id);
  return permission;
}

async function associateProfile(input: {
  userId: string;
  profileId: string;
  permissionIds: string[];
}) {
  await prismaTest.usuarioPerfil.create({
    data: {
      usuarioId: input.userId,
      perfilId: input.profileId,
    },
  });

  if (input.permissionIds.length > 0) {
    await prismaTest.perfilPermissao.createMany({
      data: input.permissionIds.map((permissionId) => ({
        perfilId: input.profileId,
        permissaoId: permissionId,
      })),
    });
  }
}

function claimsFor(user: {
  authUserId: string;
  funcionarioId: string | null;
  email: string;
}): SessionClaims {
  return {
    sub: user.authUserId,
    email: user.email,
    app_metadata: user.funcionarioId
      ? { funcionario_id: user.funcionarioId }
      : {},
  };
}

function createAuthorizationService(
  user: {
    authUserId: string;
    funcionarioId: string | null;
    email: string;
  },
  claims: SessionClaims = claimsFor(user),
) {
  const gateway: SessionAuthGateway = {
    signInWithPassword: vi.fn(),
    getClaims: vi.fn().mockResolvedValue(claims),
    signOutCurrent: vi.fn().mockResolvedValue(undefined),
  };
  const sessionService = new ResolveSessionAccessService(
    new PrismaSessionAccessRepository(prismaTest),
    gateway,
  );

  return {
    gateway,
    service: new AuthorizationService(
      sessionService,
      new PrismaAuthorizationRepository(prismaTest),
    ),
  };
}

async function cleanupOwnRecords() {
  const userIds = [...trackedUserIds];
  const profileIds = [...trackedProfileIds];
  const permissionIds = [...trackedPermissionIds];
  const employeeIds = [...trackedEmployeeIds];

  if (profileIds.length > 0 || permissionIds.length > 0) {
    await prismaTest.perfilPermissao.deleteMany({
      where: {
        OR: [
          { perfilId: { in: profileIds } },
          { permissaoId: { in: permissionIds } },
        ],
      },
    });
  }
  if (userIds.length > 0 || profileIds.length > 0) {
    await prismaTest.usuarioPerfil.deleteMany({
      where: {
        OR: [{ usuarioId: { in: userIds } }, { perfilId: { in: profileIds } }],
      },
    });
  }
  if (userIds.length > 0) {
    await prismaTest.usuario.deleteMany({ where: { id: { in: userIds } } });
  }
  if (profileIds.length > 0) {
    await prismaTest.perfil.deleteMany({ where: { id: { in: profileIds } } });
  }
  if (permissionIds.length > 0) {
    await prismaTest.permissao.deleteMany({
      where: { id: { in: permissionIds } },
    });
  }
  if (employeeIds.length > 0) {
    await prismaTest.funcionario.deleteMany({
      where: { id: { in: employeeIds } },
    });
  }

  trackedUserIds.clear();
  trackedEmployeeIds.clear();
  trackedProfileIds.clear();
  trackedPermissionIds.clear();
}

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

describe("autorização persistida no schema test", () => {
  it("concede acesso total ao Admin ativo sem perfil", async () => {
    const user = await createUser({ tipoUsuario: TipoUsuario.ADMIN });
    const { service } = createAuthorizationService(user);

    await expect(service.hasPermission("qualquer.permissao")).resolves.toBe(
      true,
    );
    await expect(service.requireAdmin()).resolves.toMatchObject({
      usuarioId: user.id,
      tipoUsuario: TipoUsuario.ADMIN,
    });
    await expect(
      prismaTest.usuarioPerfil.count({ where: { usuarioId: user.id } }),
    ).resolves.toBe(0);
  });

  it("bloqueia Admin inativo", async () => {
    const user = await createUser({
      tipoUsuario: TipoUsuario.ADMIN,
      status: StatusUsuario.INATIVO,
    });
    const { gateway, service } = createAuthorizationService(user);

    await expect(service.requireAdmin()).rejects.toEqual(
      new AuthorizationError("ACCESS_DENIED"),
    );
    expect(gateway.signOutCurrent).toHaveBeenCalledOnce();
  });

  it("soma permissões de múltiplos perfis ativos sem duplicar códigos", async () => {
    const user = await createUser({});
    const firstProfile = await createProfile();
    const secondProfile = await createProfile();
    const sharedPermission = await createPermission();
    const additionalPermission = await createPermission();
    await associateProfile({
      userId: user.id,
      profileId: firstProfile.id,
      permissionIds: [sharedPermission.id],
    });
    await associateProfile({
      userId: user.id,
      profileId: secondProfile.id,
      permissionIds: [sharedPermission.id, additionalPermission.id],
    });
    const { service } = createAuthorizationService(user);
    const authenticatedUser = await service.requireAuthenticatedUser();

    await expect(
      service.resolveEffectivePermissions(authenticatedUser),
    ).resolves.toEqual(
      new Set([sharedPermission.codigo, additionalPermission.codigo]),
    );
    await expect(
      service.hasAllPermissions([
        sharedPermission.codigo,
        additionalPermission.codigo,
      ]),
    ).resolves.toBe(true);
  });

  it("ignora perfil inativo e mantém usuário sem perfil sem permissões", async () => {
    const user = await createUser({});
    const inactiveProfile = await createProfile(false);
    const permission = await createPermission();
    await associateProfile({
      userId: user.id,
      profileId: inactiveProfile.id,
      permissionIds: [permission.id],
    });
    const { service } = createAuthorizationService(user);

    await expect(service.hasPermission(permission.codigo)).resolves.toBe(false);

    const userWithoutProfile = await createUser({});
    const runtimeWithoutProfile =
      createAuthorizationService(userWithoutProfile);
    await expect(
      runtimeWithoutProfile.service.resolveEffectivePermissions(
        await runtimeWithoutProfile.service.requireAuthenticatedUser(),
      ),
    ).resolves.toEqual(new Set());
  });

  it.each([StatusUsuario.AGUARDANDO_ACESSO, StatusUsuario.INATIVO])(
    "bloqueia usuário regular com status %s",
    async (status) => {
      const user = await createUser({ status });
      const { service } = createAuthorizationService(user);

      await expect(
        service.hasPermission("rh.funcionarios.visualizar"),
      ).resolves.toBe(false);
      await expect(
        service.requirePermission("rh.funcionarios.visualizar"),
      ).rejects.toBeInstanceOf(AuthorizationError);
    },
  );

  it("nega permissão ausente sem expor detalhes internos", async () => {
    const user = await createUser({});
    const sensitiveId = randomUUID();
    const { service } = createAuthorizationService(user, {
      ...claimsFor(user),
      app_metadata: { funcionario_id: sensitiveId },
    });

    let capturedError: unknown;
    try {
      await service.requirePermission("permissao.ausente");
    } catch (error) {
      capturedError = error;
    }

    expect(capturedError).toEqual(new AuthorizationError("ACCESS_DENIED"));
    expect(JSON.stringify(capturedError)).not.toContain(sensitiveId);
  });

  it("reflete alteração de perfil na requisição seguinte", async () => {
    const user = await createUser({});
    const profile = await createProfile();
    const permission = await createPermission();
    await associateProfile({
      userId: user.id,
      profileId: profile.id,
      permissionIds: [permission.id],
    });

    const firstRequest = createAuthorizationService(user);
    await expect(
      firstRequest.service.hasPermission(permission.codigo),
    ).resolves.toBe(true);

    await prismaTest.perfil.update({
      where: { id: profile.id },
      data: { ativo: false },
    });

    const nextRequest = createAuthorizationService(user);
    await expect(
      nextRequest.service.hasPermission(permission.codigo),
    ).resolves.toBe(false);
  });
});
