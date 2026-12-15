import { it, vi, expect } from "vitest";
import { GET, POST } from "./route";
import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";
const { auth, executar } = vi.hoisted(() => ({
  auth: vi.fn(),
  executar: vi.fn(),
}));
vi.mock("@/modules/auth/authorization/authorization.server", () => ({
  requireAuthenticatedUser: auth,
}));
vi.mock("@/modules/perfil/runtime", () => ({
  createSenhaRuntime: () => ({ executar }),
}));
it("rejeita sessão ausente e repassa só a identidade autenticada", async () => {
  auth.mockRejectedValueOnce(new AuthorizationError("AUTHENTICATION_REQUIRED"));
  expect((await GET()).status).toBe(401);
  auth.mockResolvedValue({
    usuarioId: "alvo",
    tipoUsuario: "REGULAR",
    incorporacao: { email: "a" },
  });
  executar.mockResolvedValue("CONFLITO");
  const res = await POST(
    new Request("http://localhost/api/perfil/senha", {
      method: "POST",
      body: "{}",
    }),
  );
  expect(res.status).toBe(409);
  expect(executar).toHaveBeenCalledWith(
    { usuarioId: "alvo", tipoUsuario: "REGULAR", incorporado: true },
    {},
  );
  expect(res.headers.get("cache-control")).toContain("no-store");
});
