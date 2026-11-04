import { afterEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  authorize: vi.fn(),
  metadata: vi.fn(),
  execute: vi.fn(),
}));
vi.mock("@/modules/auth/authorization/authorization.server", () => ({
  requirePermission: mocks.authorize,
}));
vi.mock("@/modules/admin/secrets/smtp-secret.runtime", () => ({
  createSmtpSecretRuntime: () => mocks,
}));
import { POST, GET } from "./route";
import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";
vi.mock("@/core/config/env-server", () => ({
  getAppUrl: () => "http://localhost",
}));
it("aceita origem pública configurada atrás do gateway sem confiar em forwarded-host", async () => {
  mocks.execute.mockResolvedValue({ versao: 1 });
  const response = await POST(
    new Request("http://127.0.0.1:3101/api/administracao/secrets", {
      method: "POST",
      headers: {
        origin: "http://localhost",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        acao: "salvar",
        senha: "ficticia",
        revisao: null,
      }),
    }),
  );
  expect(response.status).toBe(200);
  expect(mocks.execute).toHaveBeenCalledOnce();
});
afterEach(() => vi.resetAllMocks());
function request(body: string, origin = "http://localhost") {
  return new Request("http://localhost/api/administracao/secrets", {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body,
  });
}
it("nega permissão antes de ler o corpo", async () => {
  mocks.authorize.mockRejectedValue(new AuthorizationError("ACCESS_DENIED"));
  expect((await POST(request("senha-privada"))).status).toBe(403);
  expect(mocks.execute).not.toHaveBeenCalled();
});
it("rejeita origem externa, JSON inválido e corpo excessivo sem retornar valores", async () => {
  const spoofed = new Request(
    "https://external.test/api/administracao/secrets",
    {
      method: "POST",
      headers: {
        origin: "https://external.test",
        "x-forwarded-host": "localhost",
        "content-type": "application/json",
      },
      body: "{}",
    },
  );
  expect((await POST(spoofed)).status).toBe(403);
  expect((await POST(request("{}", "https://external.test"))).status).toBe(403);
  expect((await POST(request("senha-privada"))).status).toBe(400);
  expect((await POST(request("a".repeat(24_001)))).status).toBe(413);
  expect(mocks.execute).not.toHaveBeenCalled();
});
it("resposta privada não é cacheável", async () => {
  mocks.metadata.mockResolvedValue({ status: "VALIDA", versao: 1 });
  const response = await GET();
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(await response.json()).toEqual({ status: "VALIDA", versao: 1 });
});
