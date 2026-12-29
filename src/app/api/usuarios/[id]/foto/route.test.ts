import { it, vi, expect } from "vitest";
import { GET } from "./route";
import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";
const { auth, obterFoto } = vi.hoisted(() => ({
  auth: vi.fn(),
  obterFoto: vi.fn(),
}));
vi.mock("@/modules/auth/authorization/authorization.server", () => ({
  requireAuthenticatedUser: auth,
}));
vi.mock("@/modules/perfil/foto.server", () => ({ obterFoto }));
const consultar = () =>
  GET(new Request("http://localhost"), {
    params: Promise.resolve({ id: "11111111-1111-4111-8111-111111111111" }),
  });
it("protege o acesso direto e a troca de contexto", async () => {
  for (const [code, status] of [
    ["AUTHENTICATION_REQUIRED", 401],
    ["ACCESS_CONTEXT_CHANGED", 409],
  ] as const) {
    auth.mockRejectedValueOnce(new AuthorizationError(code));
    expect((await consultar()).status).toBe(status);
  }
  expect(obterFoto).not.toHaveBeenCalled();
  auth.mockResolvedValue({ usuarioId: "eu" });
  obterFoto.mockResolvedValueOnce(null);
  expect((await consultar()).status).toBe(404);
  obterFoto.mockResolvedValue({
    type: "image/png",
    bytes: new Uint8Array([1]),
  });
  const result = await consultar();
  expect(result.headers.get("Cache-Control")).toBe("private, no-store");
  expect(result.headers.get("Content-Type")).toBe("image/png");
  expect(result.headers.get("X-Content-Type-Options")).toBe("nosniff");
  expect(result.headers.has("Location")).toBe(false);
  expect(new Uint8Array(await result.arrayBuffer())).toEqual(
    new Uint8Array([1]),
  );
});

it("rejeita CPF no lugar do ID de usuário sem consultar a origem", async () => {
  auth.mockResolvedValue({ usuarioId: "eu" });
  obterFoto.mockClear();
  const result = await GET(new Request("http://localhost"), {
    params: Promise.resolve({ id: "01234567890" }),
  });
  expect(result.status).toBe(404);
  expect(await result.text()).toBe("");
  expect(obterFoto).not.toHaveBeenCalled();
});
