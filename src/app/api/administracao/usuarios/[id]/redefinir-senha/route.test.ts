import { describe, expect, it, vi, afterEach } from "vitest";
import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";
const { issue } = vi.hoisted(() => ({ issue: vi.fn() }));
vi.mock("@/modules/admin/usuarios/usuario-senha.runtime", () => ({
  createUsuarioSenhaRuntime: () => ({ issue }),
}));
import { POST } from "./route";
afterEach(() => vi.resetAllMocks());
describe("POST redefinir senha", () => {
  it("retorna apenas credencial/expiração, sem cache e com correlação do servidor", async () => {
    issue.mockResolvedValue({
      password: "synthetic",
      expiresAt: new Date("2026-11-03T20:00:00Z"),
      digest: "never-return",
    });
    const body = { confirmado: true };
    const response = await POST(
      new Request("http://localhost/", {
        method: "POST",
        body: JSON.stringify(body),
        headers: { "X-Correlation-ID": "untrusted" },
      }),
      { params: Promise.resolve({ id: "target" }) },
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(response.headers.get("X-Correlation-ID")).not.toBe("untrusted");
    expect(await response.json()).toEqual({
      temporaryPassword: "synthetic",
      expiresAt: "2026-11-03T20:00:00.000Z",
    });
    expect(issue).toHaveBeenCalledWith(
      "target",
      body,
      response.headers.get("X-Correlation-ID"),
    );
  });
  it.each([
    new Error("synthetic-secret"),
    new AuthorizationError("ACCESS_DENIED"),
  ])("não revela dados internos em falhas %#", async (error) => {
    issue.mockRejectedValue(error);
    const response = await POST(
      new Request("http://localhost/", {
        method: "POST",
        body: '{"confirmado":true}',
      }),
      { params: Promise.resolve({ id: "target" }) },
    );
    expect(response.status).toBe(
      error instanceof AuthorizationError ? 403 : 500,
    );
    expect(await response.text()).not.toContain("synthetic-secret");
  });
  it("trata JSON inválido", async () => {
    const response = await POST(
      new Request("http://localhost/", { method: "POST", body: "{" }),
      { params: Promise.resolve({ id: "target" }) },
    );
    expect(response.status).toBe(400);
    expect(issue).not.toHaveBeenCalled();
  });
});
