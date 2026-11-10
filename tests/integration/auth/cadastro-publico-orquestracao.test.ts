import { randomInt, randomUUID } from "node:crypto";

import {
  CodigoFalhaCadastroPendente,
  StatusCadastroPendente,
  TipoUsuario,
} from "@/generated/prisma/client";
import { prismaTest } from "@/core/database/prisma-test";
import type {
  AuthUserCadastroPublico,
  AtualizarMetadataAuthInput,
  CadastroPublicoAuthGateway,
  CadastrarUsuarioAuthInput,
  ReenviarConfirmacaoAuthInput,
} from "@/modules/auth/cadastro-publico/gateways/cadastro-publico-auth.gateway";
import { PrismaCadastroPublicoRepository } from "@/modules/auth/cadastro-publico/repositories/cadastro-publico.repository";
import { GerenciarPendenciaCadastroPublicoService } from "@/modules/auth/cadastro-publico/services/gerenciar-pendencia.service";
import { OrquestrarCadastroPublicoService } from "@/modules/auth/cadastro-publico/services/orquestrar-cadastro-publico.service";
import { TransicionarCadastroPendenteService } from "@/modules/auth/cadastro-publico/services/transicionar-cadastro.service";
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
const pendingManager = new GerenciarPendenciaCadastroPublicoService(repository);
const pendingTransition = new TransicionarCadastroPendenteService(repository);
const confirmationUrl = "https://erp.cifraengenharia.com.br/auth/confirm";

const trackedPendingIds = new Set<string>();
const trackedEmployeeIds = new Set<string>();

class FakeAuthGateway implements CadastroPublicoAuthGateway {
  readonly users = new Map<string, AuthUserCadastroPublico>();
  readonly deletedUsers: string[] = [];
  readonly resends: ReenviarConfirmacaoAuthInput[] = [];
  sessionCreated = false;
  failMetadata = false;
  failDelete = false;
  failResend = false;
  beforeResendFailure?: () => Promise<void>;

  async cadastrarUsuario(input: CadastrarUsuarioAuthInput) {
    const user = {
      id: randomUUID(),
      userMetadata: {
        signup_nonce: input.signupNonce,
        preferencia: "preservada",
      },
      appMetadata: {
        provider: "email",
      },
    };
    this.users.set(user.id, user);

    return {
      usuario: user,
      sessaoCriada: this.sessionCreated,
    };
  }

  async reenviarConfirmacao(
    input: ReenviarConfirmacaoAuthInput,
  ): Promise<void> {
    this.resends.push(input);

    if (this.failResend) {
      await this.beforeResendFailure?.();
      throw new Error("erro simulado do provedor");
    }
  }

  async consultarUsuarioPorId(
    authUserId: string,
  ): Promise<AuthUserCadastroPublico | null> {
    return this.users.get(authUserId) ?? null;
  }

  async atualizarMetadata(
    authUserId: string,
    input: AtualizarMetadataAuthInput,
  ): Promise<void> {
    if (this.failMetadata) {
      throw new Error("erro simulado do provedor");
    }

    const current = this.users.get(authUserId);
    if (!current) {
      throw new Error("usuário simulado não encontrado");
    }

    this.users.set(authUserId, {
      ...current,
      userMetadata: input.userMetadata,
      appMetadata: input.appMetadata,
    });
  }

  async excluirUsuario(authUserId: string): Promise<void> {
    if (this.failDelete) {
      throw new Error("erro simulado do provedor");
    }

    this.deletedUsers.push(authUserId);
    this.users.delete(authUserId);
  }
}

function createCpf(): string {
  return randomInt(10_000_000_000, 99_999_999_999).toString();
}

function createEmail(): string {
  return `it-orquestracao-${randomUUID()}@cifraengenharia.com.br`;
}

async function createEmployee() {
  const employee = await prismaTest.funcionario.create({
    data: {
      ...createFuncionarioPessoaData(),
      nome: "Danilo Souza Brun",
      cpf: createCpf(),
      vinculos: { create: createVinculoFuncionarioData() },
    },
  });
  trackedEmployeeIds.add(employee.id);

  return employee;
}

function createOrchestrator(gateway: CadastroPublicoAuthGateway) {
  return new OrquestrarCadastroPublicoService(
    pendingManager,
    pendingTransition,
    gateway,
    randomUUID,
    () => confirmationUrl,
  );
}

async function executeRegistration(
  gateway: FakeAuthGateway,
  employeeId: string,
  email = createEmail(),
) {
  const result = await createOrchestrator(gateway).execute({
    funcionarioId: employeeId,
    email,
    senha: "senha-secreta-de-teste",
    requestId: randomUUID(),
  });
  const pending = await prismaTest.cadastroPendente.findFirstOrThrow({
    where: { funcionarioId: employeeId },
    orderBy: { createdAt: "desc" },
  });
  trackedPendingIds.add(pending.id);

  return { result, pending, email };
}

async function createPendingForResend(employeeId: string, email: string) {
  const created = await pendingManager.execute({
    funcionarioId: employeeId,
    email,
    requestId: randomUUID(),
  });
  trackedPendingIds.add(created.cadastroPendenteId);

  return prismaTest.cadastroPendente.findUniqueOrThrow({
    where: { id: created.cadastroPendenteId },
  });
}

async function cleanupOwnRecords() {
  const pendingIds = [...trackedPendingIds];
  const employeeIds = [...trackedEmployeeIds];

  if (pendingIds.length > 0) {
    await prismaTest.auditoria.deleteMany({
      where: {
        entidade: "CADASTRO_PENDENTE",
        entidadeId: { in: pendingIds },
      },
    });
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
}

afterEach(async () => {
  await cleanupOwnRecords();
});

afterAll(async () => {
  await prismaTest.$disconnect();
});

describe("orquestração do cadastro público no schema test", () => {
  it("cria a conta simulada, vincula auth_user_id e mantém a pendência PENDENTE", async () => {
    const employee = await createEmployee();
    const gateway = new FakeAuthGateway();

    const { result, pending } = await executeRegistration(gateway, employee.id);

    expect(result).toEqual({
      status: "AGUARDANDO_CONFIRMACAO_EMAIL",
    });
    expect(pending.status).toBe(StatusCadastroPendente.PENDENTE);
    expect(pending.authUserId).not.toBeNull();
    expect(pending.confirmadoEm).toBeNull();
    expect(gateway.users.get(pending.authUserId!)).toMatchObject({
      userMetadata: {
        preferencia: "preservada",
      },
      appMetadata: {
        provider: "email",
        funcionario_id: employee.id,
      },
    });
    expect(
      gateway.users.get(pending.authUserId!)?.userMetadata,
    ).not.toHaveProperty("signup_nonce");
    await expect(
      prismaTest.usuario.count({
        where: { funcionarioId: employee.id },
      }),
    ).resolves.toBe(0);
  });

  it("falha de metadata marca FALHA e remove a conta simulada", async () => {
    const employee = await createEmployee();
    const gateway = new FakeAuthGateway();
    gateway.failMetadata = true;

    await expect(
      executeRegistration(gateway, employee.id),
    ).rejects.toMatchObject({ code: "CADASTRO_NAO_CONCLUIDO" });

    const pending = await prismaTest.cadastroPendente.findFirstOrThrow({
      where: { funcionarioId: employee.id },
    });
    trackedPendingIds.add(pending.id);
    expect(pending).toMatchObject({
      status: StatusCadastroPendente.FALHA,
      codigoFalha: CodigoFalhaCadastroPendente.APP_METADATA_FALHOU,
    });
    expect(gateway.deletedUsers).toHaveLength(1);
    expect(gateway.users.size).toBe(0);
  });

  it("falha da exclusão compensatória usa o código específico", async () => {
    const employee = await createEmployee();
    const gateway = new FakeAuthGateway();
    gateway.failMetadata = true;
    gateway.failDelete = true;

    await expect(
      executeRegistration(gateway, employee.id),
    ).rejects.toMatchObject({ code: "CADASTRO_NAO_CONCLUIDO" });

    const pending = await prismaTest.cadastroPendente.findFirstOrThrow({
      where: { funcionarioId: employee.id },
    });
    trackedPendingIds.add(pending.id);
    expect(pending).toMatchObject({
      status: StatusCadastroPendente.FALHA,
      codigoFalha: CodigoFalhaCadastroPendente.COMPENSACAO_AUTH_FALHOU,
    });
    expect(gateway.users.size).toBe(1);
  });

  it("reenvio bem-sucedido mantém a pendência e reserva um reenvio", async () => {
    const employee = await createEmployee();
    const email = createEmail();
    const original = await createPendingForResend(employee.id, email);
    const gateway = new FakeAuthGateway();

    await expect(
      createOrchestrator(gateway).execute({
        funcionarioId: employee.id,
        email,
        senha: "senha-secreta-de-teste",
        requestId: randomUUID(),
      }),
    ).resolves.toEqual({
      status: "AGUARDANDO_CONFIRMACAO_EMAIL",
    });

    const pending = await prismaTest.cadastroPendente.findUniqueOrThrow({
      where: { id: original.id },
    });
    expect(pending).toMatchObject({
      status: StatusCadastroPendente.PENDENTE,
      reenviosNaJanela: 1,
      versao: 2,
    });
    expect(gateway.resends).toEqual([
      {
        email,
        emailRedirectTo: confirmationUrl,
      },
    ]);
  });

  it("falha de reenvio restaura contador, janela e validade", async () => {
    const employee = await createEmployee();
    const email = createEmail();
    const original = await createPendingForResend(employee.id, email);
    const gateway = new FakeAuthGateway();
    gateway.failResend = true;

    await expect(
      createOrchestrator(gateway).execute({
        funcionarioId: employee.id,
        email,
        senha: "senha-secreta-de-teste",
        requestId: randomUUID(),
      }),
    ).rejects.toMatchObject({ code: "CADASTRO_NAO_CONCLUIDO" });

    const restored = await prismaTest.cadastroPendente.findUniqueOrThrow({
      where: { id: original.id },
    });
    expect(restored).toMatchObject({
      status: StatusCadastroPendente.PENDENTE,
      expiraEm: original.expiraEm,
      reenviosNaJanela: original.reenviosNaJanela,
      janelaReenviosIniciadaEm: original.janelaReenviosIniciadaEm,
      ultimoReenvioEm: original.ultimoReenvioEm,
      versao: 3,
    });
    await expect(
      prismaTest.auditoria.count({
        where: { entidadeId: original.id },
      }),
    ).resolves.toBe(1);
  });

  it("conflito otimista na restauração mantém a tentativa consumida", async () => {
    const employee = await createEmployee();
    const email = createEmail();
    const original = await createPendingForResend(employee.id, email);
    const gateway = new FakeAuthGateway();
    gateway.failResend = true;
    gateway.beforeResendFailure = async () => {
      await prismaTest.cadastroPendente.update({
        where: { id: original.id },
        data: { versao: { increment: 1 } },
      });
    };

    await expect(
      createOrchestrator(gateway).execute({
        funcionarioId: employee.id,
        email,
        senha: "senha-secreta-de-teste",
        requestId: randomUUID(),
      }),
    ).rejects.toMatchObject({ code: "CADASTRO_NAO_CONCLUIDO" });

    const consumed = await prismaTest.cadastroPendente.findUniqueOrThrow({
      where: { id: original.id },
    });
    expect(consumed).toMatchObject({
      status: StatusCadastroPendente.PENDENTE,
      reenviosNaJanela: 1,
      versao: 3,
    });
  });

  it("auditorias não contêm senha, nonce, e-mail ou metadata", async () => {
    const employee = await createEmployee();
    const gateway = new FakeAuthGateway();
    gateway.failMetadata = true;
    const email = createEmail();
    const senha = "senha-super-secreta";

    await expect(
      createOrchestrator(gateway).execute({
        funcionarioId: employee.id,
        email,
        senha,
        requestId: randomUUID(),
      }),
    ).rejects.toMatchObject({ code: "CADASTRO_NAO_CONCLUIDO" });

    const pending = await prismaTest.cadastroPendente.findFirstOrThrow({
      where: { funcionarioId: employee.id },
    });
    trackedPendingIds.add(pending.id);
    const audits = await prismaTest.auditoria.findMany({
      where: { entidadeId: pending.id },
    });
    const serialized = JSON.stringify(audits);

    expect(serialized).not.toContain(email);
    expect(serialized).not.toContain(senha);
    expect(serialized).not.toContain("signup_nonce");
    expect(serialized).not.toContain("user_metadata");
    expect(serialized).not.toContain("app_metadata");
    await expect(
      prismaTest.usuario.count({
        where: { tipoUsuario: TipoUsuario.ADMIN },
      }),
    ).resolves.toBe(initialAdmins);
  });
});
