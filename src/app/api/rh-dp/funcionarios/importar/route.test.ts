import { it, expect, vi } from "vitest";
import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";
import { POST, GET } from "./route";
const authorize = vi.hoisted(() => vi.fn());
vi.mock("@/modules/auth/authorization/authorization.server", () => ({
  requirePermission: authorize,
}));
vi.mock("@/core/database/prisma", () => ({ prisma: {} }));
vi.mock("@/core/config/env-server", () => ({
  getAuthRateLimitHmacSecret: () => Buffer.alloc(32),
}));
it.each(["previa", "confirmar", "modelo"])(
  "exige permissão antes de ler o arquivo em %s",
  async (fase) => {
    authorize.mockRejectedValueOnce(new AuthorizationError("ACCESS_DENIED"));
    const request = new Request(
      "http://localhost/api/rh-dp/funcionarios/importar?modelo=csv",
      { headers: { "X-Importacao": fase } },
    );
    const result = await (fase === "modelo" ? GET : POST)(request);
    expect(authorize).toHaveBeenCalledWith("rh.funcionarios.importar");
    expect(result.status).toBe(403);
  },
);
it("baixa o modelo autorizado sem cache", async () => {
  authorize.mockResolvedValueOnce({ usuarioId: "rh" });
  const res = await GET(
    new Request("http://localhost/api/rh-dp/funcionarios/importar?modelo=csv"),
  );
  expect(res.status).toBe(200);
  expect(res.headers.get("cache-control")).toContain("no-store");
  expect((await res.text()).trim().split(";")).toHaveLength(20);
});
