import { randomInt, randomUUID } from "node:crypto";

import { prismaTest } from "@/core/database/prisma-test";
import { StatusUsuario, TipoUsuario } from "@/generated/prisma/client";
import { PrismaSessionAccessRepository } from "@/modules/auth/session/session-access.repository";
import { ResolveSessionAccessService } from "@/modules/auth/session/session-access.service";
import type {
  SessionAuthGateway,
  SessionClaims,
} from "@/modules/auth/session/session-auth.gateway";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { createFuncionarioPessoaData } from "../funcionario-fixtures";

const trackedUserIds = new Set<string>();
const trackedEmployeeIds = new Set<string>();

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

  trackedUserIds.clear();
  trackedEmployeeIds.clear();
}

afterEach(async () => {
  await cleanupOwnRecords();
});

afterAll(async () => {
  await prismaTest.$disconnect();
});

describe("acesso da sessão com persistência real", () => {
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
      identificacao: `i***@cifraengenharia.com.br`,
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
