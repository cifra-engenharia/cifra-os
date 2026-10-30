import { randomInt, randomUUID } from "node:crypto";

import { createRollbackTestDatabase } from "../admin-transfer-fixture";
import { StatusUsuario, TipoUsuario } from "@/generated/prisma/client";
import { PrismaSessionAccessRepository } from "@/modules/auth/session/session-access.repository";
import { ResolveSessionAccessService } from "@/modules/auth/session/session-access.service";
import type {
  SessionAuthGateway,
  SessionClaims,
} from "@/modules/auth/session/session-auth.gateway";
import { PrismaSessionPolicyRepository } from "@/modules/auth/session/session-policy.repository";
import { EnforceSessionPolicyService } from "@/modules/auth/session/session-policy.service";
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
const rollbackDatabase = createRollbackTestDatabase();
const prismaTest = rollbackDatabase.database;
beforeEach(() => rollbackDatabase.begin());

const trackedUserIds = new Set<string>();
const trackedEmployeeIds = new Set<string>();
const adminIdsToRestore = new Set<string>();

function createEmail(): string {
  return `it-session-${randomUUID()}@cifraengenharia.com.br`;
}

async function createEmployee() {
  const employee = await prismaTest.funcionario.create({
    data: {
      ...createFuncionarioPessoaData(),
      nome: "Funcionário Sessão Integração",
      cpf: randomInt(10_000_000_000, 99_999_999_999).toString(),
    },
  });
  trackedEmployeeIds.add(employee.id);
  return employee;
}

async function createUser(input: {
  tipoUsuario: TipoUsuario;
  status: StatusUsuario;
  funcionarioId?: string | null;
}) {
  if (
    input.tipoUsuario === TipoUsuario.ADMIN &&
    input.status === StatusUsuario.ATIVO
  ) {
    const existing = await prismaTest.usuario.findFirst({
      where: {
        tipoUsuario: TipoUsuario.ADMIN,
        status: StatusUsuario.ATIVO,
      },
    });
    if (existing) {
      await prismaTest.usuario.update({
        where: { id: existing.id },
        data: { status: StatusUsuario.INATIVO },
      });
      adminIdsToRestore.add(existing.id);
    }
  }
  const user = await prismaTest.usuario.create({
    data: {
      authUserId: randomUUID(),
      funcionarioId: input.funcionarioId ?? null,
      email: createEmail(),
      tipoUsuario: input.tipoUsuario,
      status: input.status,
    },
  });
  trackedUserIds.add(user.id);
  return user;
}

function createGateway(claims: SessionClaims | null): SessionAuthGateway & {
  signOutCurrent: ReturnType<typeof vi.fn>;
} {
  return {
    signInWithPassword: vi.fn(),
    getClaims: vi.fn().mockResolvedValue(claims),
    signOutCurrent: vi.fn().mockResolvedValue(undefined),
  };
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

async function cleanupOwnRecords() {
  const userIds = [...trackedUserIds];
  const employeeIds = [...trackedEmployeeIds];

  if (userIds.length > 0) {
    await prismaTest.usuarioPerfil.deleteMany({
      where: { usuarioId: { in: userIds } },
    });
    await prismaTest.usuario.deleteMany({ where: { id: { in: userIds } } });
  }

  if (employeeIds.length > 0) {
    await prismaTest.funcionario.deleteMany({
      where: { id: { in: employeeIds } },
    });
  }

  if (adminIdsToRestore.size > 0) {
    await prismaTest.usuario.updateMany({
      where: { id: { in: [...adminIdsToRestore] } },
      data: { status: StatusUsuario.ATIVO },
    });
  }

  trackedUserIds.clear();
  trackedEmployeeIds.clear();
  adminIdsToRestore.clear();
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

describe("acesso da sessão com persistência real", () => {
  it("captura e preserva a política de uma nova sessão", async () => {
    const employee = await createEmployee();
    const user = await createUser({
      tipoUsuario: TipoUsuario.REGULAR,
      status: StatusUsuario.ATIVO,
      funcionarioId: employee.id,
    });
    const sessionId = randomUUID();
    const gateway = createGateway({
      ...claimsFor(user),
      session_id: sessionId,
      iat: Math.floor(new Date("2026-09-21T08:00:00.000Z").getTime() / 1_000),
    });
    const policyProvider = {
      getSessionPolicy: vi.fn().mockResolvedValue({
        timeoutInatividadeMinutos: 240,
        duracaoMaximaHoras: 8,
      }),
    };
    const enforcer = new EnforceSessionPolicyService(
      new PrismaSessionPolicyRepository(prismaTest),
      policyProvider,
      () => new Date("2026-09-21T09:00:00.000Z"),
    );
    const service = new ResolveSessionAccessService(
      new PrismaSessionAccessRepository(prismaTest),
      gateway,
      enforcer,
    );

    await expect(
      service.execute({ iniciarSessao: true }),
    ).resolves.toMatchObject({
      status: "AUTORIZADO",
    });
    await expect(
      prismaTest.sessaoAplicacao.findUniqueOrThrow({ where: { sessionId } }),
    ).resolves.toMatchObject({
      timeoutInatividadeMinutos: 240,
      duracaoMaximaHoras: 8,
    });

    policyProvider.getSessionPolicy.mockResolvedValue({
      timeoutInatividadeMinutos: 30,
      duracaoMaximaHoras: 1,
    });
    await service.execute();
    await expect(
      prismaTest.sessaoAplicacao.findUniqueOrThrow({ where: { sessionId } }),
    ).resolves.toMatchObject({
      timeoutInatividadeMinutos: 240,
      duracaoMaximaHoras: 8,
    });
    expect(policyProvider.getSessionPolicy).toHaveBeenCalledOnce();
  });

  it("autoriza Admin ativo sem funcionário e sem perfil", async () => {
    const user = await createUser({
      tipoUsuario: TipoUsuario.ADMIN,
      status: StatusUsuario.ATIVO,
    });
    const gateway = createGateway(claimsFor(user));
    const service = new ResolveSessionAccessService(
      new PrismaSessionAccessRepository(prismaTest),
      gateway,
    );

    await expect(service.execute()).resolves.toEqual({
      status: "AUTORIZADO",
      usuarioId: user.id,
      tipoUsuario: TipoUsuario.ADMIN,
      identificacao: `${user.email.slice(0, 1)}***@${user.email.split("@")[1]}`,
    });
    await expect(
      prismaTest.usuarioPerfil.count({ where: { usuarioId: user.id } }),
    ).resolves.toBe(0);
  });

  it("autoriza usuário regular ATIVO com vínculo consistente", async () => {
    const employee = await createEmployee();
    const user = await createUser({
      tipoUsuario: TipoUsuario.REGULAR,
      status: StatusUsuario.ATIVO,
      funcionarioId: employee.id,
    });
    const gateway = createGateway(claimsFor(user));
    const service = new ResolveSessionAccessService(
      new PrismaSessionAccessRepository(prismaTest),
      gateway,
    );

    await expect(service.execute()).resolves.toMatchObject({
      status: "AUTORIZADO",
      tipoUsuario: TipoUsuario.REGULAR,
    });
  });

  it("mantém usuário AGUARDANDO_ACESSO fora das rotas privadas", async () => {
    const employee = await createEmployee();
    const user = await createUser({
      tipoUsuario: TipoUsuario.REGULAR,
      status: StatusUsuario.AGUARDANDO_ACESSO,
      funcionarioId: employee.id,
    });
    const gateway = createGateway(claimsFor(user));
    const service = new ResolveSessionAccessService(
      new PrismaSessionAccessRepository(prismaTest),
      gateway,
    );

    await expect(service.execute()).resolves.toEqual({
      status: "AGUARDANDO_ACESSO",
    });
  });

  it("desconecta usuário INATIVO", async () => {
    const employee = await createEmployee();
    const user = await createUser({
      tipoUsuario: TipoUsuario.REGULAR,
      status: StatusUsuario.INATIVO,
      funcionarioId: employee.id,
    });
    const gateway = createGateway(claimsFor(user));
    const service = new ResolveSessionAccessService(
      new PrismaSessionAccessRepository(prismaTest),
      gateway,
    );

    await expect(service.execute()).resolves.toEqual({ status: "BLOQUEADO" });
    expect(gateway.signOutCurrent).toHaveBeenCalledOnce();
  });

  it("bloqueia identidade ausente ou conflitante sem expor dados", async () => {
    const employee = await createEmployee();
    const user = await createUser({
      tipoUsuario: TipoUsuario.REGULAR,
      status: StatusUsuario.ATIVO,
      funcionarioId: employee.id,
    });
    const conflictingId = randomUUID();
    const gateway = createGateway({
      ...claimsFor(user),
      app_metadata: { funcionario_id: conflictingId },
    });
    const service = new ResolveSessionAccessService(
      new PrismaSessionAccessRepository(prismaTest),
      gateway,
    );

    const result = await service.execute();

    expect(result).toEqual({ status: "BLOQUEADO" });
    expect(JSON.stringify(result)).not.toContain(conflictingId);
    expect(gateway.signOutCurrent).toHaveBeenCalledOnce();

    const missingGateway = createGateway({
      sub: randomUUID(),
      email: createEmail(),
      app_metadata: { funcionario_id: employee.id },
    });
    const missingService = new ResolveSessionAccessService(
      new PrismaSessionAccessRepository(prismaTest),
      missingGateway,
    );

    await expect(missingService.execute()).resolves.toEqual({
      status: "BLOQUEADO",
    });
    expect(missingGateway.signOutCurrent).toHaveBeenCalledOnce();
  });
});
