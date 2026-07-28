import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { createSupabaseAdminClient } from "@/core/supabase/admin";

const { createClientMock } = vi.hoisted(() => ({
  createClientMock: vi.fn(),
}));

vi.mock("@supabase/supabase-js", () => ({
  createClient: createClientMock,
}));

const variableNames = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  "SUPABASE_SECRET_KEY",
] as const;

const originalValues = Object.fromEntries(
  variableNames.map((name) => [name, process.env[name]]),
);

function setValidServerEnv() {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://projeto-teste.supabase.co";
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY =
    "chave-publicavel-exclusiva-de-teste";
  process.env.SUPABASE_SECRET_KEY = "chave-secreta-exclusiva-de-teste";
}

beforeEach(() => {
  createClientMock.mockReset();
  variableNames.forEach((name) => {
    delete process.env[name];
  });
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

describe("createSupabaseAdminClient", () => {
  it("rejeita a chave secreta ausente somente ao criar o cliente", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://projeto-teste.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY =
      "chave-publicavel-exclusiva-de-teste";

    expect(() => createSupabaseAdminClient()).toThrow("SUPABASE_SECRET_KEY");
    expect(createClientMock).not.toHaveBeenCalled();
  });

  it("cria o cliente administrativo com persistência de autenticação desabilitada", () => {
    setValidServerEnv();
    const expectedClient = { origem: "mock-administrativo" };

    createClientMock.mockReturnValue(expectedClient);

    expect(createSupabaseAdminClient()).toBe(expectedClient);
    expect(createClientMock).toHaveBeenCalledWith(
      "https://projeto-teste.supabase.co",
      "chave-secreta-exclusiva-de-teste",
      {
        auth: {
          autoRefreshToken: false,
          detectSessionInUrl: false,
          persistSession: false,
        },
      },
    );
  });
});
