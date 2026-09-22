import { randomUUID } from "node:crypto";

import { CodigoFalhaCadastroPendente } from "@/generated/prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { CadastroPublicoAuthGateway } from "../gateways/cadastro-publico-auth.gateway";
import { OrquestrarCadastroPublicoService } from "./orquestrar-cadastro-publico.service";

const funcionarioId = "11111111-1111-4111-8111-111111111111";
const cadastroPendenteId = "22222222-2222-4222-8222-222222222222";
const authUserId = "33333333-3333-4333-8333-333333333333";
const requestId = "44444444-4444-4444-8444-444444444444";
const fixedNonce = "55555555-5555-4555-8555-555555555555";
const email = "danilo@cifraengenharia.com.br";
const senha = "senha-secreta-de-teste";
const confirmationUrl = "https://erp.cifraengenharia.com.br/auth/confirm";
const providerRawError = "erro bruto secreto do Supabase";

const renewalSnapshot = {
  expiraEm: new Date("2026-07-30T12:00:00.000Z"),
  reenviosNaJanela: 0,
  janelaReenviosIniciadaEm: null,
  ultimoReenvioEm: null,
};

const pendingManager = {
  execute: vi.fn(),
  compensarReenvio: vi.fn(),
};

const pendingTransition = {
  vincularAuthUser: vi.fn(),
  falhar: vi.fn(),
};

const authGateway = {
  cadastrarUsuario: vi.fn(),
  reenviarConfirmacao: vi.fn(),
  consultarUsuarioPorId: vi.fn(),
  atualizarMetadata: vi.fn(),
  excluirUsuario: vi.fn(),
};

function createService(nonceFactory: () => string = () => fixedNonce) {
  return new OrquestrarCadastroPublicoService(
    pendingManager,
    pendingTransition,
    authGateway as CadastroPublicoAuthGateway,
    nonceFactory,
    () => confirmationUrl,
  );
}

function creationInput() {
  return {
    funcionarioId,
    email,
    senha,
    requestId,
  };
}

function mockCreatedPending() {
  pendingManager.execute.mockResolvedValue({
    cadastroPendenteId,
    versao: 1,
    acao: "CRIAR_USUARIO_AUTH",
  });
}

function mockRenewedPending() {
  pendingManager.execute.mockResolvedValue({
    cadastroPendenteId,
    versao: 2,
    acao: "REENVIAR_CONFIRMAR_EMAIL",
    reservaAnterior: renewalSnapshot,
  });
}

function mockNewAuthUser(options?: {
  sessionCreated?: boolean;
  nonce?: unknown;
}) {
  authGateway.cadastrarUsuario.mockResolvedValue({
    usuario: {
      id: authUserId,
      userMetadata: { signup_nonce: fixedNonce },
      appMetadata: {},
    },
    sessaoCriada: options?.sessionCreated ?? false,
  });
  authGateway.consultarUsuarioPorId.mockResolvedValue({
    id: authUserId,
    userMetadata: {
      signup_nonce: options && "nonce" in options ? options.nonce : fixedNonce,
      preferencia: "preservada",
    },
    appMetadata: {
      provider: "email",
      campo_existente: "preservado",
    },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mockCreatedPending();
  mockNewAuthUser();
  pendingManager.compensarReenvio.mockResolvedValue(true);
  pendingTransition.vincularAuthUser.mockResolvedValue({
    id: cadastroPendenteId,
    versao: 2,
  });
  pendingTransition.falhar.mockResolvedValue({
    id: cadastroPendenteId,
    versao: 2,
  });
  authGateway.atualizarMetadata.mockResolvedValue(undefined);
  authGateway.excluirUsuario.mockResolvedValue(undefined);
  authGateway.reenviarConfirmacao.mockResolvedValue(undefined);
});

describe("OrquestrarCadastroPublicoService — criação", () => {
  it("consulta a política antes de criar a pendência e a identidade", async () => {
    const validatePassword = vi.fn().mockRejectedValue(new Error("fraca"));
    const service = new OrquestrarCadastroPublicoService(
      pendingManager,
      pendingTransition,
      authGateway as CadastroPublicoAuthGateway,
      () => fixedNonce,
      () => confirmationUrl,
      { validatePassword },
    );

    await expect(service.execute(creationInput())).rejects.toThrow("fraca");
    expect(validatePassword).toHaveBeenCalledWith(senha);
    expect(pendingManager.execute).not.toHaveBeenCalled();
  });

  it("envia nonce UUID e exige ausência de sessão para concluir", async () => {
    authGateway.consultarUsuarioPorId.mockImplementation(async () => ({
      id: authUserId,
      userMetadata: {
        signup_nonce: authGateway.cadastrarUsuario.mock.calls[0][0].signupNonce,
      },
      appMetadata: {},
    }));
    const service = createService(randomUUID);

    await expect(service.execute(creationInput())).resolves.toEqual({
      status: "AGUARDANDO_CONFIRMACAO_EMAIL",
    });

    const signupInput = authGateway.cadastrarUsuario.mock.calls[0][0];
    expect(signupInput).toMatchObject({
      email,
      senha,
      emailRedirectTo: confirmationUrl,
    });
    expect(signupInput.signupNonce).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });

  it("prossegue somente quando o nonce consultado pela Admin API coincide", async () => {
    const service = createService();

    await service.execute(creationInput());

    expect(authGateway.consultarUsuarioPorId).toHaveBeenCalledWith(authUserId);
    expect(pendingTransition.vincularAuthUser).toHaveBeenCalledWith({
      cadastroPendenteId,
      authUserId,
      versao: 1,
    });
  });

  it.each([
    ["ausente", undefined],
    ["diferente", "66666666-6666-4666-8666-666666666666"],
  ])(
    "trata nonce %s como conta ambígua sem alterar ou excluir a conta",
    async (_, nonce) => {
      mockNewAuthUser({ nonce });
      const service = createService();

      await expect(service.execute(creationInput())).rejects.toMatchObject({
        code: "CADASTRO_NAO_CONCLUIDO",
      });

      expect(authGateway.atualizarMetadata).not.toHaveBeenCalled();
      expect(authGateway.excluirUsuario).not.toHaveBeenCalled();
      expect(pendingTransition.falhar).toHaveBeenCalledWith({
        cadastroPendenteId,
        requestId,
        versao: 1,
        codigoFalha: CodigoFalhaCadastroPendente.AUTH_SIGNUP_FALHOU,
      });
    },
  );

  it("preserva metadados, remove signup_nonce e grava funcionario_id confiável", async () => {
    const service = createService();

    await service.execute(creationInput());

    expect(authGateway.atualizarMetadata).toHaveBeenCalledWith(authUserId, {
      userMetadata: {
        preferencia: "preservada",
      },
      appMetadata: {
        provider: "email",
        campo_existente: "preservado",
        funcionario_id: funcionarioId,
      },
    });
  });

  it("exclui a conta comprovadamente nova quando signUp retorna sessão", async () => {
    mockNewAuthUser({ sessionCreated: true });
    const service = createService();

    await expect(service.execute(creationInput())).rejects.toMatchObject({
      code: "CADASTRO_NAO_CONCLUIDO",
    });

    expect(authGateway.excluirUsuario).toHaveBeenCalledWith(authUserId);
    expect(authGateway.atualizarMetadata).not.toHaveBeenCalled();
    expect(pendingTransition.falhar).toHaveBeenCalledWith(
      expect.objectContaining({
        codigoFalha: CodigoFalhaCadastroPendente.AUTH_SIGNUP_FALHOU,
      }),
    );
  });

  it("compensa a conta nova quando a atualização de metadata falha", async () => {
    authGateway.atualizarMetadata.mockRejectedValue(
      new Error(providerRawError),
    );
    const service = createService();

    await expect(service.execute(creationInput())).rejects.toMatchObject({
      code: "CADASTRO_NAO_CONCLUIDO",
    });

    expect(authGateway.excluirUsuario).toHaveBeenCalledWith(authUserId);
    expect(pendingTransition.falhar).toHaveBeenCalledWith({
      cadastroPendenteId,
      requestId,
      versao: 2,
      codigoFalha: CodigoFalhaCadastroPendente.APP_METADATA_FALHOU,
    });
  });

  it("usa COMPENSACAO_AUTH_FALHOU quando a exclusão compensatória falha", async () => {
    authGateway.atualizarMetadata.mockRejectedValue(
      new Error(providerRawError),
    );
    authGateway.excluirUsuario.mockRejectedValue(new Error(providerRawError));
    const service = createService();

    await expect(service.execute(creationInput())).rejects.toMatchObject({
      code: "CADASTRO_NAO_CONCLUIDO",
    });

    expect(pendingTransition.falhar).toHaveBeenCalledWith(
      expect.objectContaining({
        codigoFalha: CodigoFalhaCadastroPendente.COMPENSACAO_AUTH_FALHOU,
      }),
    );
  });

  it("usa AUTH_SIGNUP_FALHOU sem excluir conta quando a criação falha", async () => {
    authGateway.cadastrarUsuario.mockRejectedValue(new Error(providerRawError));
    const service = createService();

    await expect(service.execute(creationInput())).rejects.toMatchObject({
      code: "CADASTRO_NAO_CONCLUIDO",
    });

    expect(authGateway.excluirUsuario).not.toHaveBeenCalled();
    expect(pendingTransition.falhar).toHaveBeenCalledWith(
      expect.objectContaining({
        codigoFalha: CodigoFalhaCadastroPendente.AUTH_SIGNUP_FALHOU,
      }),
    );
  });

  it("não expõe senha, nonce, e-mail, ID ou mensagem bruta do provedor", async () => {
    authGateway.cadastrarUsuario.mockRejectedValue(new Error(providerRawError));
    const service = createService();

    let capturedError: unknown;
    try {
      await service.execute(creationInput());
    } catch (error) {
      capturedError = error;
    }

    const serializedError = JSON.stringify(capturedError);
    expect(serializedError).not.toContain(senha);
    expect(serializedError).not.toContain(fixedNonce);
    expect(serializedError).not.toContain(email);
    expect(serializedError).not.toContain(authUserId);
    expect(serializedError).not.toContain(providerRawError);
  });

  it("rejeita senha com menos de oito caracteres antes de criar pendência", async () => {
    const service = createService();

    await expect(
      service.execute({
        ...creationInput(),
        senha: "1234567",
      }),
    ).rejects.toMatchObject({ code: "ENTRADA_INVALIDA" });
    expect(pendingManager.execute).not.toHaveBeenCalled();
    expect(authGateway.cadastrarUsuario).not.toHaveBeenCalled();
  });
});

describe("OrquestrarCadastroPublicoService — reenvio", () => {
  it("reenvia confirmação com e-mail normalizado e URL aprovada", async () => {
    mockRenewedPending();
    const service = createService();

    await expect(
      service.execute({
        ...creationInput(),
        email: " DANILO@CIFRAENGENHARIA.COM.BR ",
      }),
    ).resolves.toEqual({
      status: "AGUARDANDO_CONFIRMACAO_EMAIL",
    });

    expect(authGateway.reenviarConfirmacao).toHaveBeenCalledWith({
      email,
      emailRedirectTo: confirmationUrl,
    });
    expect(authGateway.cadastrarUsuario).not.toHaveBeenCalled();
  });

  it("tenta restaurar a reserva quando o reenvio falha", async () => {
    mockRenewedPending();
    authGateway.reenviarConfirmacao.mockRejectedValue(
      new Error(providerRawError),
    );
    const service = createService();

    await expect(service.execute(creationInput())).rejects.toMatchObject({
      code: "CADASTRO_NAO_CONCLUIDO",
    });

    expect(pendingManager.compensarReenvio).toHaveBeenCalledWith({
      cadastroPendenteId,
      versao: 2,
      reservaAnterior: renewalSnapshot,
    });
    expect(pendingTransition.falhar).not.toHaveBeenCalled();
  });

  it("mantém a tentativa consumida se a restauração também falhar", async () => {
    mockRenewedPending();
    authGateway.reenviarConfirmacao.mockRejectedValue(
      new Error(providerRawError),
    );
    pendingManager.compensarReenvio.mockRejectedValue(
      new Error("conflito otimista"),
    );
    const service = createService();

    await expect(service.execute(creationInput())).rejects.toMatchObject({
      code: "CADASTRO_NAO_CONCLUIDO",
    });

    expect(pendingManager.compensarReenvio).toHaveBeenCalledOnce();
    expect(pendingTransition.falhar).not.toHaveBeenCalled();
  });
});
