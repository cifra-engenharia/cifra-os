import { NextRequest } from "next/server";
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { updateSupabaseSession } from "@/core/supabase/proxy";

type CookieAdapter = {
  getAll: () => { name: string; value: string }[];
  setAll: (
    cookies: {
      name: string;
      value: string;
      options: { httpOnly?: boolean; path?: string };
    }[],
    headers: Record<string, string>,
  ) => void;
};

const supabaseMocks = vi.hoisted(() => ({
  createServerClient: vi.fn(),
  getClaims: vi.fn(),
  getSession: vi.fn(),
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: supabaseMocks.createServerClient,
}));

const variableNames = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
] as const;

const originalValues = Object.fromEntries(
  variableNames.map((name) => [name, process.env[name]]),
);

let cookieAdapter: CookieAdapter;

beforeEach(() => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://projeto-teste.supabase.co";
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY =
    "chave-publicavel-exclusiva-de-teste";

  supabaseMocks.createServerClient.mockReset();
  supabaseMocks.getClaims.mockReset();
  supabaseMocks.getSession.mockReset();

  supabaseMocks.createServerClient.mockImplementation(
    (_url, _key, options: { cookies: CookieAdapter }) => {
      cookieAdapter = options.cookies;

      return {
        auth: {
          getClaims: supabaseMocks.getClaims,
          getSession: supabaseMocks.getSession,
        },
      };
    },
  );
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

describe("updateSupabaseSession", () => {
  it("valida a sessão com getClaims sem chamar getSession", async () => {
    const request = new NextRequest("https://erp-cifra.test");

    await updateSupabaseSession(request);

    expect(supabaseMocks.getClaims).toHaveBeenCalledOnce();
    expect(supabaseMocks.getSession).not.toHaveBeenCalled();
  });

  it("propaga cookies e headers do Supabase para a resposta", async () => {
    supabaseMocks.getClaims.mockImplementation(async () => {
      cookieAdapter.setAll(
        [
          {
            name: "sb-sessao-teste",
            value: "token-exclusivo-de-teste",
            options: { httpOnly: true, path: "/" },
          },
        ],
        {
          "Cache-Control": "private, no-store",
          Expires: "0",
          Pragma: "no-cache",
        },
      );
    });

    const request = new NextRequest("https://erp-cifra.test");
    const response = await updateSupabaseSession(request);

    expect(request.cookies.get("sb-sessao-teste")?.value).toBe(
      "token-exclusivo-de-teste",
    );
    expect(response.headers.get("x-middleware-request-cookie")).toContain(
      "sb-sessao-teste=token-exclusivo-de-teste",
    );
    expect(response.cookies.get("sb-sessao-teste")?.value).toBe(
      "token-exclusivo-de-teste",
    );
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("expires")).toBe("0");
    expect(response.headers.get("pragma")).toBe("no-cache");
  });
});
