import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { InconsistenciaVinculoAuthError } from "@/modules/auth/cadastro-publico/domain/errors";
import {
  confirmationReceiptCookie,
  readConfirmationReceipt,
} from "@/modules/auth/cadastro-publico/security/browser-proof";

import { handleEmailConfirmation } from "./route";

const authUserId = "11111111-1111-4111-8111-111111111111";
const funcionarioId = "22222222-2222-4222-8222-222222222222";
const requestId = "33333333-3333-4333-8333-333333333333";
const tokenHash = "token-super-sensivel";
const email = "danilo@cifraengenharia.com.br";

const verifyOtp = vi.fn();
const signOut = vi.fn();
const confirmar = vi.fn();
const registrarInconsistencia = vi.fn();

function createDependencies() {
  return {
    createSupabaseClient: vi.fn(async () => ({
      auth: { verifyOtp, signOut },
    })),
    confirmar,
    registrarInconsistencia,
    appUrl: "https://erp.cifraengenharia.com.br",
    requestIdFactory: () => requestId,
  };
}

function createRequest(query = "") {
  return new NextRequest(
    `https://origem-nao-confiavel.test/auth/confirm${query}`,
  );
}

beforeEach(() => {
  verifyOtp.mockReset();
  signOut.mockReset();
  confirmar.mockReset();
  registrarInconsistencia.mockReset();

  signOut.mockResolvedValue({ error: null });
  registrarInconsistencia.mockResolvedValue(undefined);
  confirmar.mockResolvedValue({ status: "CONFIRMADO" });
  verifyOtp.mockResolvedValue({
    data: {
      user: {
        id: authUserId,
        email,
        app_metadata: { funcionario_id: funcionarioId },
      },
      session: { access_token: "sessao-sensivel" },
    },
    error: null,
  });
});

afterEach(() => vi.unstubAllEnvs());

describe("GET /auth/confirm", () => {
  it("rejeita token_hash ausente sem chamar o Supabase", async () => {
    const dependencies = createDependencies();
    const response = await handleEmailConfirmation(
      createRequest("?type=email"),
      dependencies,
    );

    expect(response.headers.get("location")).toBe(
      "https://erp.cifraengenharia.com.br/auth/confirmacao-invalida",
    );
    expect(dependencies.createSupabaseClient).not.toHaveBeenCalled();
  });

  it("aceita exclusivamente type=email", async () => {
    const dependencies = createDependencies();
    const response = await handleEmailConfirmation(
      createRequest(`?token_hash=${tokenHash}&type=recovery`),
      dependencies,
    );

    expect(response.headers.get("location")).toContain(
      "/auth/confirmacao-invalida",
    );
    expect(dependencies.createSupabaseClient).not.toHaveBeenCalled();
  });

  it("chama verifyOtp com o token e tipo corretos", async () => {
    await handleEmailConfirmation(
      createRequest(`?token_hash=${tokenHash}&type=email`),
      createDependencies(),
    );

    expect(verifyOtp).toHaveBeenCalledWith({
      token_hash: tokenHash,
      type: "email",
    });
  });

  it("direciona token inválido para a confirmação inválida", async () => {
    verifyOtp.mockResolvedValue({
      data: { user: null, session: null },
      error: new Error("falha simulada"),
    });

    const response = await handleEmailConfirmation(
      createRequest(`?token_hash=${tokenHash}&type=email`),
      createDependencies(),
    );

    expect(response.headers.get("location")).toBe(
      "https://erp.cifraengenharia.com.br/auth/confirmacao-invalida",
    );
  });

  it("mantém a sessão válida e remove dados sensíveis do redirect", async () => {
    const response = await handleEmailConfirmation(
      createRequest(
        `?token_hash=${tokenHash}&type=email&next=https://destino-malicioso.test`,
      ),
      createDependencies(),
    );
    const location = response.headers.get("location") ?? "";

    expect(location).toBe("https://erp.cifraengenharia.com.br/acesso-pendente");
    expect(location).not.toContain(tokenHash);
    expect(location).not.toContain("next=");
    expect(location).not.toContain(email);
    expect(location).not.toContain(authUserId);
    expect(signOut).not.toHaveBeenCalled();
  });

  it("confirma identidade corporativa sem vínculo de funcionário", async () => {
    verifyOtp.mockResolvedValue({
      data: {
        user: {
          id: authUserId,
          email,
          app_metadata: { cadastro_publico_email: true },
        },
        session: {},
      },
      error: null,
    });

    const pendencia = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    const dependencies = {
      ...createDependencies(),
      lerProvaNavegador: () => pendencia,
    };

    const response = await handleEmailConfirmation(
      createRequest(
        `?token_hash=${tokenHash}&type=email&cadastro=${pendencia}`,
      ),
      dependencies,
    );

    expect(confirmar).toHaveBeenCalledWith({
      authUserId,
      funcionarioId: null,
      cadastroPendenteId: pendencia,
      email,
      requestId,
    });
    expect(response.headers.get("location")).toContain("/acesso-pendente");
  });

  it("recusa confirmação em outro navegador sem consumir o link", async () => {
    const response = await handleEmailConfirmation(
      createRequest(
        "?token_hash=token-simulado&type=email&cadastro=aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      ),
      createDependencies(),
    );

    expect(verifyOtp).not.toHaveBeenCalled();
    expect(response.headers.get("location")).toContain(
      "/auth/confirmacao-invalida",
    );
  });

  it.each([true, false])(
    "emite recibo em confirmação bem-sucedida só quando habilitado (%s)",
    async (emitirReciboNaConfirmacao) => {
      vi.stubEnv(
        "AUTH_REGISTRATION_STEP_SECRET",
        Buffer.alloc(32, 1).toString("base64"),
      );
      const pendencia = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
      const sessionId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
      const payload = Buffer.from(
        JSON.stringify({ sub: authUserId, session_id: sessionId }),
      ).toString("base64url");
      verifyOtp.mockResolvedValue({
        data: {
          user: {
            id: authUserId,
            email,
            app_metadata: { cadastro_publico_email: true },
          },
          session: { access_token: `header.${payload}.signature` },
        },
        error: null,
      });
      const response = await handleEmailConfirmation(
        createRequest(
          `?token_hash=${tokenHash}&type=email&cadastro=${pendencia}`,
        ),
        {
          ...createDependencies(),
          lerProvaNavegador: () => pendencia,
          emitirReciboNaConfirmacao,
        },
      );
      const cookie = response.cookies.get(confirmationReceiptCookie);
      if (emitirReciboNaConfirmacao) {
        expect(cookie).toMatchObject({
          httpOnly: true,
          secure: true,
          sameSite: "lax",
          path: "/acesso-pendente",
        });
        expect(
          readConfirmationReceipt(cookie?.value, authUserId, sessionId),
        ).toBe(pendencia);
        expect(
          readConfirmationReceipt(cookie?.value, authUserId, requestId),
        ).toBeUndefined();
      } else expect(cookie).toBeUndefined();
    },
  );

  it("falha de forma fechada quando app_metadata é inválida", async () => {
    verifyOtp.mockResolvedValue({
      data: {
        user: { id: authUserId, email, app_metadata: {} },
        session: { access_token: "sessao-sensivel" },
      },
      error: null,
    });

    const response = await handleEmailConfirmation(
      createRequest(`?token_hash=${tokenHash}&type=email`),
      createDependencies(),
    );

    expect(signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(registrarInconsistencia).toHaveBeenCalledWith({
      requestId,
      codigo: "METADATA_FUNCIONARIO_INVALIDA",
    });
    expect(response.headers.get("location")).toContain(
      "/auth/confirmacao-invalida",
    );
  });

  it("encerra somente a sessão corrente quando o vínculo diverge", async () => {
    confirmar.mockRejectedValue(
      new InconsistenciaVinculoAuthError("FUNCIONARIO_DIVERGENTE"),
    );

    const response = await handleEmailConfirmation(
      createRequest(`?token_hash=${tokenHash}&type=email`),
      createDependencies(),
    );

    expect(signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(registrarInconsistencia).toHaveBeenCalledWith({
      requestId,
      codigo: "FUNCIONARIO_DIVERGENTE",
    });
    expect(response.headers.get("location")).toContain(
      "/auth/confirmacao-invalida",
    );
  });

  it("preserva a sessão quando a persistência falha temporariamente", async () => {
    confirmar.mockRejectedValue(
      new Error("banco temporariamente indisponível"),
    );

    const response = await handleEmailConfirmation(
      createRequest(`?token_hash=${tokenHash}&type=email`),
      createDependencies(),
    );

    expect(response.headers.get("location")).toBe(
      "https://erp.cifraengenharia.com.br/acesso-pendente",
    );
    expect(signOut).not.toHaveBeenCalled();
    expect(registrarInconsistencia).not.toHaveBeenCalled();
  });

  it("não inclui token, e-mail, IDs ou metadata no erro ou redirect", async () => {
    confirmar.mockRejectedValue(
      new InconsistenciaVinculoAuthError("AUTH_USER_DIVERGENTE"),
    );

    const response = await handleEmailConfirmation(
      createRequest(`?token_hash=${tokenHash}&type=email`),
      createDependencies(),
    );
    const serialized = JSON.stringify({
      location: response.headers.get("location"),
      auditoria: registrarInconsistencia.mock.calls,
    });

    expect(serialized).not.toContain(tokenHash);
    expect(serialized).not.toContain(email);
    expect(serialized).not.toContain(authUserId);
    expect(serialized).not.toContain(funcionarioId);
    expect(serialized).not.toContain("app_metadata");
  });
});
