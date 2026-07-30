import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  createPublicAuthClient,
  SupabaseCadastroPublicoAuthGateway,
} from "./supabase-cadastro-publico-auth.gateway";

const { createClientMock } = vi.hoisted(() => ({
  createClientMock: vi.fn(),
}));

vi.mock("@supabase/supabase-js", () => ({
  createClient: createClientMock,
}));

const variableNames = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
] as const;
const originalValues = Object.fromEntries(
  variableNames.map((name) => [name, process.env[name]]),
);

beforeEach(() => {
  createClientMock.mockReset();
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://projeto-teste.supabase.co";
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY =
    "chave-publicavel-exclusiva-de-teste";
});

afterEach(() => {
  vi.clearAllMocks();
});

afterAll(() => {
  variableNames.forEach((name) => {
    const originalValue = originalValues[name];

    if (originalValue === undefined) {
      delete process.env[name];
      return;
    }

    process.env[name] = originalValue;
  });
});

describe("SupabaseCadastroPublicoAuthGateway", () => {
  it("cria o cliente público sem persistência ou renovação de sessão", () => {
    const expectedClient = { origem: "mock-publico" };
    createClientMock.mockReturnValue(expectedClient);

    expect(createPublicAuthClient()).toBe(expectedClient);
    expect(createClientMock).toHaveBeenCalledWith(
      "https://projeto-teste.supabase.co",
      "chave-publicavel-exclusiva-de-teste",
      {
        auth: {
          autoRefreshToken: false,
          detectSessionInUrl: false,
          persistSession: false,
        },
      },
    );
  });

  it("envia nonce e URL no signUp e reenvia confirmação como signup", async () => {
    const signUp = vi.fn().mockResolvedValue({
      data: {
        user: {
          id: "11111111-1111-4111-8111-111111111111",
          user_metadata: { signup_nonce: "nonce" },
          app_metadata: {},
        },
        session: null,
      },
      error: null,
    });
    const resend = vi.fn().mockResolvedValue({ error: null });
    const publicClient = { auth: { signUp, resend } };
    const gateway = new SupabaseCadastroPublicoAuthGateway(
      (() => publicClient) as never,
      vi.fn() as never,
    );
    const input = {
      email: "danilo@cifraengenharia.com.br",
      senha: "senha-secreta",
      signupNonce: "nonce",
      emailRedirectTo: "https://erp.cifraengenharia.com.br/auth/confirm",
    };

    await expect(gateway.cadastrarUsuario(input)).resolves.toMatchObject({
      usuario: {
        id: "11111111-1111-4111-8111-111111111111",
      },
      sessaoCriada: false,
    });
    await gateway.reenviarConfirmacao({
      email: input.email,
      emailRedirectTo: input.emailRedirectTo,
    });

    expect(signUp).toHaveBeenCalledWith({
      email: input.email,
      password: input.senha,
      options: {
        data: { signup_nonce: input.signupNonce },
        emailRedirectTo: input.emailRedirectTo,
      },
    });
    expect(resend).toHaveBeenCalledWith({
      type: "signup",
      email: input.email,
      options: {
        emailRedirectTo: input.emailRedirectTo,
      },
    });
  });

  it("usa exclusivamente a Admin API para consultar, atualizar e excluir", async () => {
    const getUserById = vi.fn().mockResolvedValue({
      data: {
        user: {
          id: "11111111-1111-4111-8111-111111111111",
          user_metadata: { preferencia: "preservada" },
          app_metadata: { provider: "email" },
        },
      },
      error: null,
    });
    const updateUserById = vi.fn().mockResolvedValue({ error: null });
    const deleteUser = vi.fn().mockResolvedValue({ error: null });
    const adminClient = {
      auth: {
        admin: {
          getUserById,
          updateUserById,
          deleteUser,
        },
      },
    };
    const gateway = new SupabaseCadastroPublicoAuthGateway(
      vi.fn() as never,
      (() => adminClient) as never,
    );
    const authUserId = "11111111-1111-4111-8111-111111111111";

    await gateway.consultarUsuarioPorId(authUserId);
    await gateway.atualizarMetadata(authUserId, {
      userMetadata: { preferencia: "preservada" },
      appMetadata: { provider: "email", funcionario_id: "funcionario" },
    });
    await gateway.excluirUsuario(authUserId);

    expect(getUserById).toHaveBeenCalledWith(authUserId);
    expect(updateUserById).toHaveBeenCalledWith(authUserId, {
      user_metadata: { preferencia: "preservada" },
      app_metadata: {
        provider: "email",
        funcionario_id: "funcionario",
      },
    });
    expect(deleteUser).toHaveBeenCalledWith(authUserId);
  });
});
