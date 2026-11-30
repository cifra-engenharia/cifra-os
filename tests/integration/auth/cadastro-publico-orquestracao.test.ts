import { randomUUID } from "node:crypto";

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

const repository = new PrismaCadastroPublicoRepository(prismaTest);
const pendingManager = new GerenciarPendenciaCadastroPublicoService(repository);
const pendingTransition = new TransicionarCadastroPendenteService(repository);
const confirmationUrl = "https://erp.cifraengenharia.com.br/auth/confirm";

const trackedPendingIds = new Set<string>();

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

    const userMetadata = { ...current.userMetadata, ...input.userMetadata };
    if (userMetadata.signup_nonce === null) delete userMetadata.signup_nonce;
    this.users.set(authUserId, {
      ...current,
      userMetadata,
      appMetadata: { ...current.appMetadata, ...input.appMetadata },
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

function createEmail(): string {
  return `it-orquestracao-${randomUUID()}@cifraengenharia.com.br`;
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
  email = createEmail(),
) {
  const result = await createOrchestrator(gateway).execute({
    email,
    senha: "senha-secreta-de-teste",
    requestId: randomUUID(),
  });
  const pending = await prismaTest.cadastroPendente.findFirstOrThrow({
    where: { email },
    orderBy: { createdAt: "desc" },
  });
  trackedPendingIds.add(pending.id);

  return { result, pending, email };
}

async function createPendingForResend(email: string) {
  const created = await pendingManager.execute({
    email,
    requestId: randomUUID(),
  });
  if (created.acao !== "CRIAR_USUARIO_AUTH")
    throw new Error("Esperava uma pendência nova.");
  trackedPendingIds.add(created.cadastroPendenteId);

  return prismaTest.cadastroPendente.update({
    where: { id: created.cadastroPendenteId },
    data: { authUserId: randomUUID() },
  });
}

async function cleanupOwnRecords() {
  const pendingIds = [...trackedPendingIds];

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

  trackedPendingIds.clear();
}

afterEach(async () => {
  await cleanupOwnRecords();
});

afterAll(async () => {
  await prismaTest.$disconnect();
});

describe("orquestração do cadastro público no schema test", () => {
  it("cria a conta simulada, vincula auth_user_id e mantém a pendência PENDENTE", async () => {
    const email = createEmail();
    const gateway = new FakeAuthGateway();

    const { result, pending } = await executeRegistration(gateway, email);

    expect(result).toEqual({
      status: "AGUARDANDO_CONFIRMACAO_EMAIL",
      cadastroCriadoId: pending.id,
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
        cadastro_publico_email: true,
      },
    });
    expect(
      gateway.users.get(pending.authUserId!)?.userMetadata,
    ).not.toHaveProperty("signup_nonce");
    await expect(
      prismaTest.usuario.count({
        where: { email },
      }),
    ).resolves.toBe(0);
  });

  it("falha de metadata marca FALHA e remove a conta simulada", async () => {
    const email = createEmail();
    const gateway = new FakeAuthGateway();
    gateway.failMetadata = true;

    await expect(executeRegistration(gateway, email)).rejects.toMatchObject({
      code: "CADASTRO_NAO_CONCLUIDO",
    });

    const pending = await prismaTest.cadastroPendente.findFirstOrThrow({
      where: { email },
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
    const email = createEmail();
    const gateway = new FakeAuthGateway();
    gateway.failMetadata = true;
    gateway.failDelete = true;

    await expect(executeRegistration(gateway, email)).rejects.toMatchObject({
      code: "CADASTRO_NAO_CONCLUIDO",
    });

    const pending = await prismaTest.cadastroPendente.findFirstOrThrow({
      where: { email },
    });
    trackedPendingIds.add(pending.id);
    expect(pending).toMatchObject({
      status: StatusCadastroPendente.FALHA,
      codigoFalha: CodigoFalhaCadastroPendente.COMPENSACAO_AUTH_FALHOU,
    });
    expect(gateway.users.size).toBe(1);
  });

  it("reenvio bem-sucedido mantém a pendência e reserva um reenvio", async () => {
    const email = createEmail();
    const original = await createPendingForResend(email);
    const gateway = new FakeAuthGateway();

    await expect(
      createOrchestrator(gateway).execute({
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
        emailRedirectTo: confirmationUrl + "?cadastro=" + original.id,
      },
    ]);
  });

  it("falha de reenvio restaura contador, janela e validade", async () => {
    const email = createEmail();
    const original = await createPendingForResend(email);
    const gateway = new FakeAuthGateway();
    gateway.failResend = true;

    await expect(
      createOrchestrator(gateway).execute({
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
    const email = createEmail();
    const original = await createPendingForResend(email);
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
    const email = createEmail();
    const gateway = new FakeAuthGateway();
    gateway.failMetadata = true;
    const senha = "senha-super-secreta";

    await expect(
      createOrchestrator(gateway).execute({
        email,
        senha,
        requestId: randomUUID(),
      }),
    ).rejects.toMatchObject({ code: "CADASTRO_NAO_CONCLUIDO" });

    const pending = await prismaTest.cadastroPendente.findFirstOrThrow({
      where: { email },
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
