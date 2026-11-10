import { randomInt, randomUUID } from "node:crypto";

import { StatusCadastroPendente, TipoUsuario } from "@/generated/prisma/client";
import { prismaTest } from "@/core/database/prisma-test";
import {
  executarConsultaCadastroPublico,
  executarCriacaoCadastroPublico,
} from "@/modules/auth/cadastro-publico/actions/cadastro-publico.actions";
import type {
  AuthUserCadastroPublico,
  AtualizarMetadataAuthInput,
  CadastroPublicoAuthGateway,
  CadastrarUsuarioAuthInput,
} from "@/modules/auth/cadastro-publico/gateways/cadastro-publico-auth.gateway";
import { PrismaCadastroPublicoRepository } from "@/modules/auth/cadastro-publico/repositories/cadastro-publico.repository";
import { CadastroPublicoHmac } from "@/modules/auth/cadastro-publico/security/hmac";
import { CadastroPublicoStepToken } from "@/modules/auth/cadastro-publico/security/registration-step-token";
import { ConsultarFuncionarioCadastroPublicoService } from "@/modules/auth/cadastro-publico/services/consultar-funcionario.service";
import { GerenciarPendenciaCadastroPublicoService } from "@/modules/auth/cadastro-publico/services/gerenciar-pendencia.service";
import { OrquestrarCadastroPublicoService } from "@/modules/auth/cadastro-publico/services/orquestrar-cadastro-publico.service";
import { ConsumirRateLimitCadastroPublicoService } from "@/modules/auth/cadastro-publico/services/rate-limit.service";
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
const rateLimit = new ConsumirRateLimitCadastroPublicoService(
  repository,
  new CadastroPublicoHmac(() => Buffer.alloc(32, 41)),
);
const consultation = new ConsultarFuncionarioCadastroPublicoService(
  repository,
  rateLimit,
);
const pendingManager = new GerenciarPendenciaCadastroPublicoService(repository);
const pendingTransition = new TransicionarCadastroPendenteService(repository);
const stepToken = new CadastroPublicoStepToken(() => Buffer.alloc(32, 43));
const confirmationUrl = "https://erp.cifraengenharia.com.br/auth/confirm";

const trackedEmployeeIds = new Set<string>();
const trackedUserIds = new Set<string>();
const trackedPendingIds = new Set<string>();
const trackedAttemptRequestIds = new Set<string>();

class InterfaceFlowAuthGateway implements CadastroPublicoAuthGateway {
  readonly users = new Map<string, AuthUserCadastroPublico>();

  async cadastrarUsuario(input: CadastrarUsuarioAuthInput) {
    const user: AuthUserCadastroPublico = {
      id: randomUUID(),
      userMetadata: { signup_nonce: input.signupNonce },
      appMetadata: {},
    };
    this.users.set(user.id, user);

    return {
      usuario: user,
      sessaoCriada: false,
    };
  }

  async reenviarConfirmacao(): Promise<void> {}

  async consultarUsuarioPorId(
    authUserId: string,
  ): Promise<AuthUserCadastroPublico | null> {
    return this.users.get(authUserId) ?? null;
  }

  async atualizarMetadata(
    authUserId: string,
    input: AtualizarMetadataAuthInput,
  ): Promise<void> {
    const current = this.users.get(authUserId);

    if (!current) {
      throw new Error("Usuário simulado ausente.");
    }

    this.users.set(authUserId, {
      ...current,
      userMetadata: input.userMetadata,
      appMetadata: input.appMetadata,
    });
  }

  async excluirUsuario(authUserId: string): Promise<void> {
    this.users.delete(authUserId);
  }
}

function createCpf(): string {
  return randomInt(10_000_000_000, 99_999_999_999).toString();
}

function createIp(): string {
  return `198.51.${randomInt(1, 254)}.${randomInt(1, 254)}`;
}

function createEmail(): string {
  return `it-interface-${randomUUID()}@cifraengenharia.com.br`;
}

async function createEmployee(active = true) {
  const employee = await prismaTest.funcionario.create({
    data: {
      ...createFuncionarioPessoaData(),
      nome: "Danilo Souza Brun",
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

function createOrchestrator(gateway: CadastroPublicoAuthGateway) {
  return new OrquestrarCadastroPublicoService(
    pendingManager,
    pendingTransition,
    gateway,
    randomUUID,
    () => confirmationUrl,
  );
}

async function consultEmployee(employee: { id: string; cpf: string }) {
  const requestId = randomUUID();
  trackedAttemptRequestIds.add(requestId);

  return executarConsultaCadastroPublico(
    { cpf: employee.cpf },
    {
      headers: new Headers({ "x-forwarded-for": createIp() }),
      consultar: (input) => consultation.execute(input),
      stepToken,
      requestIdFactory: () => requestId,
    },
  );
}

async function finishRegistration(
  temporaryLink: string,
  gateway: InterfaceFlowAuthGateway,
  email = createEmail(),
) {
  return executarCriacaoCadastroPublico(
    {
      vinculoTemporario: temporaryLink,
      email,
      senha: "senha-secreta-de-teste",
      confirmarSenha: "senha-secreta-de-teste",
    },
    {
      orquestrar: (input) => createOrchestrator(gateway).execute(input),
      stepToken,
      requestIdFactory: randomUUID,
    },
  );
}

async function cleanupOwnRecords() {
  const pendingIds = [...trackedPendingIds];
  const employeeIds = [...trackedEmployeeIds];
  const userIds = [...trackedUserIds];
  const attemptRequestIds = [...trackedAttemptRequestIds];

  if (pendingIds.length > 0) {
    await prismaTest.auditoria.deleteMany({
      where: {
        entidade: "CADASTRO_PENDENTE",
        entidadeId: { in: pendingIds },
      },
    });
  }

  if (userIds.length > 0) {
    await prismaTest.usuarioPerfil.deleteMany({
      where: { usuarioId: { in: userIds } },
    });
    await prismaTest.auditoria.deleteMany({
      where: { entidade: "USUARIO", entidadeId: { in: userIds } },
    });
    await prismaTest.usuario.deleteMany({
      where: { id: { in: userIds } },
    });
  }

  if (pendingIds.length > 0) {
    await prismaTest.cadastroPendente.deleteMany({
      where: { id: { in: pendingIds } },
    });
  }

  if (attemptRequestIds.length > 0) {
    await prismaTest.tentativaCadastroPublico.deleteMany({
      where: { requestId: { in: attemptRequestIds } },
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
  trackedAttemptRequestIds.clear();
}

afterEach(async () => {
  await cleanupOwnRecords();
});

afterAll(async () => {
  await prismaTest.$disconnect();
});

describe("fluxo de interface do cadastro público no schema test", () => {
  it("consulta aprovada emite vínculo opaco válido", async () => {
    const employee = await createEmployee();
    const result = await consultEmployee(employee);

    expect(result).toMatchObject({
      status: "ELEGIVEL",
      nomeMascarado: "Danilo S. B.",
    });

    if (result.status !== "ELEGIVEL") {
      throw new Error("A consulta deveria ser elegível.");
    }

    expect(stepToken.verificar(result.vinculoTemporario)).toMatchObject({
      funcionarioId: employee.id,
    });
    expect(JSON.stringify(result)).not.toContain(employee.id);
    expect(JSON.stringify(result)).not.toContain(employee.cpf);
  });

  it("identificador adulterado é rejeitado sem criar pendência", async () => {
    const employee = await createEmployee();
    const consultationResult = await consultEmployee(employee);

    if (consultationResult.status !== "ELEGIVEL") {
      throw new Error("A consulta deveria ser elegível.");
    }

    const lastCharacter = consultationResult.vinculoTemporario.endsWith("A")
      ? "B"
      : "A";
    const tampered = `${consultationResult.vinculoTemporario.slice(0, -1)}${lastCharacter}`;
    const gateway = new InterfaceFlowAuthGateway();
    const result = await finishRegistration(tampered, gateway);

    expect(result).toMatchObject({ status: "ERRO" });
    expect(gateway.users.size).toBe(0);
    await expect(
      prismaTest.cadastroPendente.count({
        where: { funcionarioId: employee.id },
      }),
    ).resolves.toBe(0);
  });

  it("etapa final revalida vínculo empregatício ativo", async () => {
    const employee = await createEmployee();
    const consultationResult = await consultEmployee(employee);

    if (consultationResult.status !== "ELEGIVEL") {
      throw new Error("A consulta deveria ser elegível.");
    }

    await prismaTest.vinculoFuncionario.updateMany({
      where: { funcionarioId: employee.id, dataDesligamento: null },
      data: { dataDesligamento: new Date("2026-08-05T00:00:00.000Z") },
    });
    const gateway = new InterfaceFlowAuthGateway();
    const result = await finishRegistration(
      consultationResult.vinculoTemporario,
      gateway,
    );

    expect(result).toMatchObject({ status: "ERRO" });
    expect(gateway.users.size).toBe(0);
    expect(JSON.stringify(result)).not.toContain("FUNCIONARIO_NAO_ELEGIVEL");
  });

  it("usuário local existente bloqueia o fluxo com resposta genérica", async () => {
    const employee = await createEmployee();
    const localUser = await prismaTest.usuario.create({
      data: {
        authUserId: randomUUID(),
        funcionarioId: employee.id,
        email: createEmail(),
        tipoUsuario: TipoUsuario.REGULAR,
        status: "AGUARDANDO_ACESSO",
      },
    });
    trackedUserIds.add(localUser.id);
    const result = await consultEmployee(employee);

    expect(result).toEqual({
      status: "ERRO",
      mensagem:
        "Não foi possível continuar o cadastro. Confira os dados ou procure o setor responsável.",
    });
  });

  it("cria e vincula pendência sem criar usuário local ou Admin", async () => {
    const employee = await createEmployee();
    const consultationResult = await consultEmployee(employee);

    if (consultationResult.status !== "ELEGIVEL") {
      throw new Error("A consulta deveria ser elegível.");
    }

    const gateway = new InterfaceFlowAuthGateway();
    const result = await finishRegistration(
      consultationResult.vinculoTemporario,
      gateway,
    );
    const pending = await prismaTest.cadastroPendente.findFirstOrThrow({
      where: { funcionarioId: employee.id },
    });
    trackedPendingIds.add(pending.id);

    expect(result).toEqual({ status: "SUCESSO" });
    expect(pending.status).toBe(StatusCadastroPendente.PENDENTE);
    expect(pending.authUserId).not.toBeNull();
    expect(gateway.users.get(pending.authUserId!)).toMatchObject({
      appMetadata: { funcionario_id: employee.id },
    });
    await expect(
      prismaTest.usuario.count({
        where: { funcionarioId: employee.id },
      }),
    ).resolves.toBe(0);
    await expect(
      prismaTest.usuario.count({
        where: { tipoUsuario: TipoUsuario.ADMIN },
      }),
    ).resolves.toBe(initialAdmins);
  });

  it("mantém auditoria sanitizada no fluxo concluído", async () => {
    const employee = await createEmployee();
    const consultationResult = await consultEmployee(employee);

    if (consultationResult.status !== "ELEGIVEL") {
      throw new Error("A consulta deveria ser elegível.");
    }

    const gateway = new InterfaceFlowAuthGateway();
    const email = createEmail();
    const result = await finishRegistration(
      consultationResult.vinculoTemporario,
      gateway,
      email,
    );
    const pending = await prismaTest.cadastroPendente.findFirstOrThrow({
      where: { funcionarioId: employee.id },
    });
    trackedPendingIds.add(pending.id);
    const audits = await prismaTest.auditoria.findMany({
      where: { entidadeId: pending.id },
    });
    const serialized = JSON.stringify(audits);

    expect(result).toEqual({ status: "SUCESSO" });
    expect(serialized).not.toContain(employee.cpf);
    expect(serialized).not.toContain(email);
    expect(serialized).not.toContain("senha-secreta-de-teste");
    expect(serialized).not.toContain(consultationResult.vinculoTemporario);
    expect(serialized).not.toContain("signup_nonce");
  });
});
