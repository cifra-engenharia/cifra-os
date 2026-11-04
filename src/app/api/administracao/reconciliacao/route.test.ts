import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";
const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  list: vi.fn(),
  inspect: vi.fn(),
  execute: vi.fn(),
}));
vi.mock("@/modules/auth/authorization/authorization.server", () => ({
  requireAdmin: mocks.requireAdmin,
}));
vi.mock("@/core/config/env-server", () => ({
  getAppUrl: () => "http://localhost:3100",
}));
vi.mock("@/modules/admin/reconciliacao/runtime", () => ({
  createReconciliacaoRuntime: () => mocks,
}));
import { GET, POST } from "./route";
const url = "http://localhost:3100/api/administracao/reconciliacao";
const request = (body: unknown, origin = "http://localhost:3100") =>
  new Request(url, {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireAdmin.mockResolvedValue({ usuarioId: randomUUID() });
  mocks.list.mockResolvedValue([]);
});
describe("API de reconciliação", () => {
  it("nega consulta e execução para regular", async () => {
    mocks.requireAdmin.mockRejectedValue(
      new AuthorizationError("ACCESS_DENIED"),
    );
    expect((await GET(new Request(url))).status).toBe(403);
    expect((await POST(request({}))).status).toBe(403);
    expect(mocks.list).not.toHaveBeenCalled();
    expect(mocks.execute).not.toHaveBeenCalled();
  });
  it("rejeita mutação cross-origin", async () => {
    expect((await POST(request({}, "https://outro.example"))).status).toBe(403);
    expect(mocks.execute).not.toHaveBeenCalled();
  });
  it("consulta é privada e sem cache", async () => {
    const response = await GET(new Request(url));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });
  it("encaminha conferência explícita por POST", async () => {
    const id = randomUUID();
    mocks.inspect.mockResolvedValue({ id });
    expect(
      (
        await POST(
          request({ comando: "CONFERIR", origem: "EMAIL", operacaoId: id }),
        )
      ).status,
    ).toBe(200);
    expect(mocks.inspect).toHaveBeenCalledWith("EMAIL", id);
  });
  it("não expõe erro do provedor", async () => {
    mocks.execute.mockRejectedValue(
      new Error("credencial-sintetica-nao-publicar"),
    );
    const response = await POST(request({}));
    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain(
      "credencial-sintetica-nao-publicar",
    );
  });
});
