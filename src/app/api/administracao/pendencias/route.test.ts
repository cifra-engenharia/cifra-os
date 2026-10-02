import { beforeEach, expect, it, vi } from "vitest";
import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";
const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  listar: vi.fn(),
  referencias: vi.fn(),
}));
vi.mock("@/modules/auth/authorization/authorization.server", () => ({
  requirePermissionContext: mocks.auth,
}));
vi.mock("@/modules/admin/pendencias/runtime", () => ({
  createPendenciaRuntime: () => mocks,
}));
import { GET } from "./route";
beforeEach(() => {
  vi.clearAllMocks();
  mocks.auth.mockResolvedValue({
    user: { tipoUsuario: "REGULAR" },
    permissions: new Set(["admin.pendencias.visualizar"]),
  });
  mocks.listar.mockResolvedValue({ items: [], total: 0 });
  mocks.referencias.mockResolvedValue({ modulos: [], responsaveis: [] });
});
it("exige consulta e não concede escrita implicitamente", async () => {
  const res = await GET(
    new Request("http://localhost/api/administracao/pendencias?status=ABERTA"),
  );
  expect(mocks.auth).toHaveBeenCalledWith("admin.pendencias.visualizar");
  expect(mocks.listar).toHaveBeenCalledWith({ status: "ABERTA" });
  expect(await res.json()).toMatchObject({ capabilities: { resolver: false } });
  expect(res.headers.get("cache-control")).toBe("private, no-store");
});
it("Admin autorizado possui capacidade de atendimento", async () => {
  mocks.auth.mockResolvedValue({
    user: { tipoUsuario: "ADMIN" },
    permissions: new Set(),
  });
  expect(
    await (
      await GET(new Request("http://localhost/api/administracao/pendencias"))
    ).json(),
  ).toMatchObject({ capabilities: { resolver: true } });
});
it("nega dados antes de acessar o service", async () => {
  mocks.auth.mockRejectedValue(new AuthorizationError("ACCESS_DENIED"));
  expect(
    (await GET(new Request("http://localhost/api/administracao/pendencias")))
      .status,
  ).toBe(403);
  expect(mocks.listar).not.toHaveBeenCalled();
});
