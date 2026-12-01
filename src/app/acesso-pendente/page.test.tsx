import { StatusUsuario } from "@/generated/prisma/client";
import { InconsistenciaVinculoAuthError } from "@/modules/auth/cadastro-publico/domain/errors";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { resolveAccessPending } from "./page";

const authUserId = "11111111-1111-4111-8111-111111111111";
const funcionarioId = "22222222-2222-4222-8222-222222222222";
const requestId = "33333333-3333-4333-8333-333333333333";

const getClaims = vi.fn();
const getSession = vi.fn();
const signOut = vi.fn();
const bootstrap = vi.fn();
const prepararSessaoConfirmada = vi.fn();
const registrarInconsistencia = vi.fn();

function createDependencies() {
  return {
    createSupabaseClient: vi.fn(async () => ({
      auth: { getClaims, getSession, signOut },
    })),
    bootstrap,
    prepararSessaoConfirmada,
    registrarInconsistencia,
    requestIdFactory: () => requestId,
  };
}

beforeEach(() => {
  getClaims.mockReset();
  getSession.mockReset();
  signOut.mockReset();
  bootstrap.mockReset();
  prepararSessaoConfirmada.mockReset();
  registrarInconsistencia.mockReset();

  getClaims.mockResolvedValue({
    data: {
      claims: {
        sub: authUserId,
        email: "danilo@cifraengenharia.com.br",
        app_metadata: { funcionario_id: funcionarioId },
      },
    },
    error: null,
  });
  signOut.mockResolvedValue({ error: null });
  bootstrap.mockResolvedValue({ status: StatusUsuario.AGUARDANDO_ACESSO });
  registrarInconsistencia.mockResolvedValue(undefined);
});

describe("página /acesso-pendente", () => {
  it("usa getClaims e nunca usa getSession para validar a identidade", async () => {
    await expect(resolveAccessPending(createDependencies())).resolves.toBe(
      "PENDENTE",
    );

    expect(getClaims).toHaveBeenCalledOnce();
    expect(getSession).not.toHaveBeenCalled();
    expect(bootstrap).toHaveBeenCalledWith({
      authUserId,
      funcionarioId,
      email: "danilo@cifraengenharia.com.br",
      requestId,
    });
  });

  it("direciona sessão ausente para o login", async () => {
    getClaims.mockResolvedValue({ data: null, error: null });

    await expect(resolveAccessPending(createDependencies())).resolves.toBe(
      "LOGIN",
    );
    expect(bootstrap).not.toHaveBeenCalled();
  });

  it("mantém resposta genérica quando a validação da sessão falha", async () => {
    getClaims.mockRejectedValue(new Error("falha simulada do provedor"));

    await expect(resolveAccessPending(createDependencies())).resolves.toBe(
      "LOGIN",
    );
    expect(bootstrap).not.toHaveBeenCalled();
  });

  it("direciona usuário ativo para a aplicação", async () => {
    bootstrap.mockResolvedValue({ status: StatusUsuario.ATIVO });

    await expect(resolveAccessPending(createDependencies())).resolves.toBe(
      "ATIVO",
    );
    expect(prepararSessaoConfirmada).not.toHaveBeenCalled();
  });

  it.each([
    { criado: true, recibo: true, destino: "ATIVO" },
    { criado: true, recibo: false, destino: "LOGIN" },
    { criado: false, recibo: true, destino: "ATIVO" },
  ])(
    "prepara a sessão com o recibo válido e encaminha a criação ao bootstrap ($criado, $recibo)",
    async ({ criado, recibo, destino }) => {
      const sessionId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
      const claims = {
        sub: authUserId,
        email: "danilo@cifraengenharia.com.br",
        app_metadata: { cadastro_publico_email: true },
        session_id: sessionId,
        iat: 100,
      };
      getClaims.mockResolvedValue({ data: { claims }, error: null });
      const recuperarConfirmacao = vi
        .fn()
        .mockResolvedValue(recibo ? requestId : undefined);
      bootstrap.mockResolvedValue({
        status: StatusUsuario.ATIVO,
        usuarioId: funcionarioId,
        criado,
      });
      const sessaoConfirmada = {
        sessionId,
        iniciadaEm: new Date(100_000),
        ultimaAtividadeEm: new Date(),
        timeoutInatividadeMinutos: 240,
        duracaoMaximaHoras: 8,
      };
      prepararSessaoConfirmada.mockResolvedValue(sessaoConfirmada);

      await expect(
        resolveAccessPending({ ...createDependencies(), recuperarConfirmacao }),
      ).resolves.toBe(destino);
      expect(recuperarConfirmacao).toHaveBeenCalledWith(authUserId, sessionId);
      if (recibo) expect(prepararSessaoConfirmada).toHaveBeenCalledWith(claims);
      else expect(prepararSessaoConfirmada).not.toHaveBeenCalled();
      expect(bootstrap).toHaveBeenCalledWith({
        authUserId,
        funcionarioId: null,
        email: claims.email,
        requestId,
        ...(recibo && { cadastroPendenteId: requestId, sessaoConfirmada }),
      });
    },
  );

  it("não reativa usuário inativo e encerra somente a sessão corrente", async () => {
    bootstrap.mockResolvedValue({ status: StatusUsuario.INATIVO });

    await expect(resolveAccessPending(createDependencies())).resolves.toBe(
      "CONFIRMACAO_INVALIDA",
    );
    expect(signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(registrarInconsistencia).toHaveBeenCalledWith({
      requestId,
      codigo: "USUARIO_LOCAL_INATIVO",
    });
  });

  it("encerra a sessão diante de vínculo conflitante", async () => {
    bootstrap.mockRejectedValue(
      new InconsistenciaVinculoAuthError("USUARIO_LOCAL_CONFLITANTE"),
    );

    await expect(resolveAccessPending(createDependencies())).resolves.toBe(
      "CONFIRMACAO_INVALIDA",
    );
    expect(signOut).toHaveBeenCalledWith({ scope: "local" });
  });

  it("preserva a sessão para recuperação após falha temporária", async () => {
    bootstrap.mockRejectedValue(new Error("timeout simulado"));

    await expect(resolveAccessPending(createDependencies())).resolves.toBe(
      "PENDENTE",
    );
    expect(signOut).not.toHaveBeenCalled();
  });
});
