import { randomInt, randomUUID } from "node:crypto";
import { limparAvisosCadastro } from "./limpar-avisos-cadastro";

import {
  StatusCadastroPendente,
  StatusUsuario,
  TipoUsuario,
} from "@/generated/prisma/client";
import { prismaTest } from "@/core/database/prisma-test";
import type { CadastroPublicoRepository } from "@/modules/auth/cadastro-publico/repositories/cadastro-publico.repository";
import { PrismaCadastroPublicoRepository } from "@/modules/auth/cadastro-publico/repositories/cadastro-publico.repository";
import { BootstrapUsuarioLocalService } from "@/modules/auth/cadastro-publico/services/bootstrap-usuario-local.service";
import { ConfirmarCadastroPendenteService } from "@/modules/auth/cadastro-publico/services/confirmar-cadastro-pendente.service";
import { RegistrarInconsistenciaAuthService } from "@/modules/auth/cadastro-publico/services/registrar-inconsistencia-auth.service";
import { beforeEach, afterAll, afterEach, describe, expect, it } from "vitest";

let initialAdmins = 0;
beforeEach(async () => {
  initialAdmins = await prismaTest.usuario.count({
    where: { tipoUsuario: "ADMIN" },
  });
});
import {
  createFuncionarioPessoaData,
  createVinculoFuncionarioData,
} from "../funcionario-fixtures";

const repository = new PrismaCadastroPublicoRepository(prismaTest);
const confirmationService = new ConfirmarCadastroPendenteService(repository);
const bootstrapService = new BootstrapUsuarioLocalService(repository);
const technicalAuditService = new RegistrarInconsistenciaAuthService(
  repository,
);

const trackedPendingIds = new Set<string>();
const trackedEmployeeIds = new Set<string>();
const trackedUserIds = new Set<string>();
const trackedRequestIds = new Set<string>();

function createCpf(): string {
  return randomInt(10_000_000_000, 99_999_999_999).toString();
}

function createEmail(): string {
  return `it-bootstrap-${randomUUID()}@cifraengenharia.com.br`;
}

function createRequestId(): string {
  const id = randomUUID();
  trackedRequestIds.add(id);
  return id;
}

async function createEmployee(active = true) {
  const employee = await prismaTest.funcionario.create({
    data: {
      ...createFuncionarioPessoaData(),
      nome: "Funcionário Confirmação Integração",
      cpf: createCpf(),
      vinculos: {
        create: {
          ...createVinculoFuncionarioData(),
          dataDesligamento: active
            ? null
            : new Date("2026-01-31T00:00:00.000Z"),
        },
      },
    },
  });
  trackedEmployeeIds.add(employee.id);
  return employee;
}

async function createPending(input: {
  employeeId: string;
  authUserId?: string;
  email?: string;
  status?: StatusCadastroPendente;
}) {
  const status = input.status ?? StatusCadastroPendente.PENDENTE;
  const pending = await prismaTest.cadastroPendente.create({
    data: {
      funcionarioId: input.employeeId,
      authUserId: input.authUserId ?? randomUUID(),
      email: input.email ?? createEmail(),
      status,
      expiraEm: new Date(Date.now() + 24 * 60 * 60 * 1_000),
      confirmadoEm:
        status === StatusCadastroPendente.CONFIRMADO ? new Date() : null,
      versao: status === StatusCadastroPendente.CONFIRMADO ? 2 : 1,
    },
  });
  trackedPendingIds.add(pending.id);
  return pending;
}

async function createUser(input: {
  employeeId: string;
  authUserId: string;
  email: string;
  status?: StatusUsuario;
}) {
  const user = await prismaTest.usuario.create({
    data: {
      authUserId: input.authUserId,
      funcionarioId: input.employeeId,
      email: input.email,
      tipoUsuario: TipoUsuario.REGULAR,
      status: input.status ?? StatusUsuario.AGUARDANDO_ACESSO,
    },
  });
  trackedUserIds.add(user.id);
  return user;
}

async function cleanupOwnRecords() {
  const pendingIds = [...trackedPendingIds];
  const userIds = [...trackedUserIds];
  await limparAvisosCadastro(userIds);
  const employeeIds = [...trackedEmployeeIds];
  const requestIds = [...trackedRequestIds];

  if (userIds.length > 0) {
    await prismaTest.usuarioPerfil.deleteMany({
      where: { usuarioId: { in: userIds } },
    });
  }

  await prismaTest.auditoria.deleteMany({
    where: {
      OR: [
        ...(pendingIds.length > 0 ? [{ entidadeId: { in: pendingIds } }] : []),
        ...(userIds.length > 0 ? [{ entidadeId: { in: userIds } }] : []),
        ...(requestIds.length > 0 ? [{ requestId: { in: requestIds } }] : []),
      ],
    },
  });

  if (userIds.length > 0) {
    await prismaTest.usuario.deleteMany({
      where: { id: { in: userIds } },
    });
  }

  if (pendingIds.length > 0) {
    await prismaTest.cadastroPendente.deleteMany({
      where: { id: { in: pendingIds } },
    });
  }

  if (employeeIds.length > 0) {
    await prismaTest.vinculoFuncionario.deleteMany({
      where: { funcionarioId: { in: employeeIds } },
    });
    await prismaTest.funcionario.deleteMany({
      where: { id: { in: employeeIds } },
    });
  }

  trackedPendingIds.clear();
  trackedEmployeeIds.clear();
  trackedUserIds.clear();
  trackedRequestIds.clear();
}

afterEach(async () => {
  await cleanupOwnRecords();
});

afterAll(async () => {
  await prismaTest.$disconnect();
});

describe("confirmação e bootstrap do cadastro público", () => {
  it("reutiliza conta manual sem pendência e sem duplicar usuário ou auditoria", async () => {
    const employee = await createEmployee();
    const user = await createUser({
      employeeId: employee.id,
      authUserId: randomUUID(),
      email: createEmail(),
    });
    const input = {
      authUserId: user.authUserId,
      funcionarioId: employee.id,
      email: user.email,
      requestId: createRequestId(),
    };
    await expect(bootstrapService.execute(input)).resolves.toEqual({
      usuarioId: user.id,
      status: StatusUsuario.AGUARDANDO_ACESSO,
      criado: false,
    });
    await expect(bootstrapService.execute(input)).resolves.toEqual({
      usuarioId: user.id,
      status: StatusUsuario.AGUARDANDO_ACESSO,
      criado: false,
    });
    expect(
      await prismaTest.cadastroPendente.count({
        where: { authUserId: user.authUserId },
      }),
    ).toBe(0);
    expect(
      await prismaTest.auditoria.count({ where: { entidadeId: user.id } }),
    ).toBe(0);
  });

  it("confirma a pendência e grava a auditoria na mesma transação", async () => {
    const employee = await createEmployee();
    const pending = await createPending({ employeeId: employee.id });
    const requestId = createRequestId();

    await expect(
      confirmationService.execute({
        authUserId: pending.authUserId!,
        funcionarioId: employee.id,
        email: pending.email,
        requestId,
      }),
    ).resolves.toMatchObject({
      status: "CONFIRMADO",
      reutilizada: false,
    });

    const [confirmed, audits] = await Promise.all([
      prismaTest.cadastroPendente.findUniqueOrThrow({
        where: { id: pending.id },
      }),
      prismaTest.auditoria.findMany({
        where: { entidadeId: pending.id },
      }),
    ]);

    expect(confirmed).toMatchObject({
      status: StatusCadastroPendente.CONFIRMADO,
      versao: 2,
    });
    expect(confirmed.confirmadoEm).not.toBeNull();
    expect(audits).toHaveLength(1);
    expect(audits[0]).toMatchObject({
      acao: "ALTERACAO_STATUS",
      requestId,
      usuarioId: null,
    });
  });

  it("é idempotente depois da confirmação e não duplica auditoria", async () => {
    const employee = await createEmployee();
    const pending = await createPending({ employeeId: employee.id });
    const input = {
      authUserId: pending.authUserId!,
      funcionarioId: employee.id,
      email: pending.email,
      requestId: createRequestId(),
    };

    await confirmationService.execute(input);
    const auditCount = await prismaTest.auditoria.count({
      where: { entidadeId: pending.id },
    });

    await expect(
      confirmationService.execute({
        ...input,
        requestId: createRequestId(),
      }),
    ).resolves.toMatchObject({ reutilizada: true });
    await expect(
      prismaTest.auditoria.count({ where: { entidadeId: pending.id } }),
    ).resolves.toBe(auditCount);
  });

  it("recupera no bootstrap uma falha temporária posterior ao verifyOtp simulado", async () => {
    const employee = await createEmployee();
    const pending = await createPending({ employeeId: employee.id });
    const verifiedIdentity = {
      authUserId: pending.authUserId!,
      funcionarioId: employee.id,
      email: pending.email,
    };
    let failed = false;
    const failOnceRepository: CadastroPublicoRepository = {
      withTransaction(operation) {
        if (!failed) {
          failed = true;
          return Promise.reject(new Error("timeout simulado"));
        }

        return repository.withTransaction(operation);
      },
    };
    const firstConfirmation = new ConfirmarCadastroPendenteService(
      failOnceRepository,
    );
    const recoveryBootstrap = new BootstrapUsuarioLocalService(
      failOnceRepository,
    );

    await expect(
      firstConfirmation.execute({
        authUserId: verifiedIdentity.authUserId,
        funcionarioId: verifiedIdentity.funcionarioId,
        email: verifiedIdentity.email,
        requestId: createRequestId(),
      }),
    ).rejects.toThrow("timeout simulado");

    const recovered = await recoveryBootstrap.execute({
      ...verifiedIdentity,
      requestId: createRequestId(),
    });
    trackedUserIds.add(recovered.usuarioId);

    expect(recovered).toMatchObject({
      status: StatusUsuario.AGUARDANDO_ACESSO,
      criado: true,
    });
    await expect(
      prismaTest.cadastroPendente.findUnique({
        where: { id: pending.id },
        select: { status: true },
      }),
    ).resolves.toEqual({ status: StatusCadastroPendente.CONFIRMADO });
  });

  it("cria o usuário local uma única vez, sem perfil e sem conta Admin", async () => {
    const employee = await createEmployee();
    const pending = await createPending({ employeeId: employee.id });
    const input = {
      authUserId: pending.authUserId!,
      funcionarioId: employee.id,
      email: pending.email,
      requestId: createRequestId(),
    };

    const created = await bootstrapService.execute(input);
    trackedUserIds.add(created.usuarioId);
    const reused = await bootstrapService.execute({
      ...input,
      requestId: createRequestId(),
    });

    expect(created).toMatchObject({
      status: StatusUsuario.AGUARDANDO_ACESSO,
      criado: true,
    });
    expect(reused).toMatchObject({
      usuarioId: created.usuarioId,
      criado: false,
    });
    await expect(
      prismaTest.usuarioPerfil.count({
        where: { usuarioId: created.usuarioId },
      }),
    ).resolves.toBe(0);
    await expect(
      prismaTest.usuario.count({
        where: {
          authUserId: pending.authUserId!,
          funcionarioId: employee.id,
          email: pending.email,
        },
      }),
    ).resolves.toBe(1);
    await expect(
      prismaTest.usuario.count({
        where: { tipoUsuario: TipoUsuario.ADMIN },
      }),
    ).resolves.toBe(initialAdmins);
  });

  it("rejeita conflito por auth_user_id e reverte a confirmação", async () => {
    const pendingEmployee = await createEmployee();
    const otherEmployee = await createEmployee();
    const authUserId = randomUUID();
    const pending = await createPending({
      employeeId: pendingEmployee.id,
      authUserId,
    });
    await createUser({
      employeeId: otherEmployee.id,
      authUserId,
      email: createEmail(),
    });

    await expect(
      bootstrapService.execute({
        authUserId,
        funcionarioId: pendingEmployee.id,
        email: pending.email,
        requestId: createRequestId(),
      }),
    ).rejects.toMatchObject({ code: "USUARIO_LOCAL_CONFLITANTE" });
    await expect(
      prismaTest.cadastroPendente.findUnique({
        where: { id: pending.id },
        select: { status: true },
      }),
    ).resolves.toEqual({ status: StatusCadastroPendente.PENDENTE });
  });

  it("rejeita conflito por funcionario_id", async () => {
    const employee = await createEmployee();
    const pending = await createPending({ employeeId: employee.id });
    await createUser({
      employeeId: employee.id,
      authUserId: randomUUID(),
      email: pending.email,
    });

    await expect(
      bootstrapService.execute({
        authUserId: pending.authUserId!,
        funcionarioId: employee.id,
        email: pending.email,
        requestId: createRequestId(),
      }),
    ).rejects.toMatchObject({ code: "USUARIO_LOCAL_CONFLITANTE" });
  });

  it("rejeita funcionário sem vínculo ativo sem criar usuário", async () => {
    const employee = await createEmployee(false);
    const pending = await createPending({ employeeId: employee.id });

    await expect(
      bootstrapService.execute({
        authUserId: pending.authUserId!,
        funcionarioId: employee.id,
        email: pending.email,
        requestId: createRequestId(),
      }),
    ).rejects.toMatchObject({ code: "FUNCIONARIO_INATIVO" });
    await expect(
      prismaTest.usuario.count({ where: { funcionarioId: employee.id } }),
    ).resolves.toBe(0);
  });

  it("não reativa usuário local INATIVO", async () => {
    const employee = await createEmployee();
    const pending = await createPending({
      employeeId: employee.id,
      status: StatusCadastroPendente.CONFIRMADO,
    });
    const user = await createUser({
      employeeId: employee.id,
      authUserId: pending.authUserId!,
      email: pending.email,
      status: StatusUsuario.INATIVO,
    });

    await expect(
      bootstrapService.execute({
        authUserId: pending.authUserId!,
        funcionarioId: employee.id,
        email: pending.email,
        requestId: createRequestId(),
      }),
    ).resolves.toMatchObject({ status: StatusUsuario.INATIVO });
    await expect(
      prismaTest.usuario.findUnique({
        where: { id: user.id },
        select: { status: true },
      }),
    ).resolves.toEqual({ status: StatusUsuario.INATIVO });
  });

  it("ativa usuário existente quando há pelo menos um perfil ativo", async () => {
    const employee = await createEmployee();
    const pending = await createPending({
      employeeId: employee.id,
      status: StatusCadastroPendente.CONFIRMADO,
    });
    const user = await createUser({
      employeeId: employee.id,
      authUserId: pending.authUserId!,
      email: pending.email,
    });
    const profile = await prismaTest.perfil.findFirstOrThrow({
      where: { ativo: true },
    });
    await prismaTest.usuarioPerfil.create({
      data: {
        usuarioId: user.id,
        perfilId: profile.id,
      },
    });

    await expect(
      bootstrapService.execute({
        authUserId: pending.authUserId!,
        funcionarioId: employee.id,
        email: pending.email,
        requestId: createRequestId(),
      }),
    ).resolves.toMatchObject({ status: StatusUsuario.ATIVO });
    await expect(
      prismaTest.usuario.findUnique({
        where: { id: user.id },
        select: { status: true },
      }),
    ).resolves.toEqual({ status: StatusUsuario.ATIVO });
  });

  it("mantém auditorias livres de e-mail, auth ID e metadata", async () => {
    const employee = await createEmployee();
    const pending = await createPending({ employeeId: employee.id });
    const result = await bootstrapService.execute({
      authUserId: pending.authUserId!,
      funcionarioId: employee.id,
      email: pending.email,
      requestId: createRequestId(),
    });
    trackedUserIds.add(result.usuarioId);

    const audits = await prismaTest.auditoria.findMany({
      where: {
        OR: [{ entidadeId: pending.id }, { entidadeId: result.usuarioId }],
      },
    });
    const serialized = JSON.stringify(audits);

    expect(serialized).not.toContain(pending.email);
    expect(serialized).not.toContain(pending.authUserId!);
    expect(serialized).not.toContain("app_metadata");
    expect(serialized).not.toContain("user_metadata");
  });

  it("registra inconsistência técnica somente com código controlado", async () => {
    const technicalRequestId = createRequestId();
    const sensitiveAuthId = randomUUID();
    const sensitiveEmail = createEmail();

    await technicalAuditService.execute({
      requestId: technicalRequestId,
      codigo: "METADATA_FUNCIONARIO_INVALIDA",
    });

    const audit = await prismaTest.auditoria.findFirstOrThrow({
      where: { requestId: technicalRequestId },
    });
    const serialized = JSON.stringify(audit);

    expect(audit).toMatchObject({
      modulo: "CORE",
      entidade: "CADASTRO_PUBLICO_AUTH",
      acao: "INCONSISTENCIA_VINCULO_AUTH",
      usuarioId: null,
      dadosNovos: { codigo: "METADATA_FUNCIONARIO_INVALIDA" },
    });
    expect(serialized).not.toContain(sensitiveAuthId);
    expect(serialized).not.toContain(sensitiveEmail);
    expect(serialized).not.toContain("token");
    expect(serialized).not.toContain("metadata");
  });
});
