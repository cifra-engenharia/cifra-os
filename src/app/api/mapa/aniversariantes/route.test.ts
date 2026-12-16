import { it, expect, vi, beforeEach } from "vitest";
import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";
import { GET } from "./route";
const { auth, obter, listar } = vi.hoisted(() => ({
  auth: vi.fn(),
  obter: vi.fn(),
  listar: vi.fn(),
}));
vi.mock("@/modules/auth/authorization/authorization.server", () => ({
  requireAuthenticatedUser: auth,
}));
vi.mock("@/modules/auth/lotacao/lotacao.server", () => ({
  lotacao: { obter },
}));
vi.mock("@/modules/mapa-usuarios/runtime", () => ({
  createMapaUsuariosRuntime: () => ({ listarAniversariantes: listar }),
}));
const get = (mes: string) =>
  GET(new Request("http://localhost/api/mapa/aniversariantes?mes=" + mes));
beforeEach(() => {
  vi.clearAllMocks();
  auth.mockResolvedValue({ tipoUsuario: "REGULAR", usuarioId: "a" });
  obter.mockResolvedValue("PE");
});
it("exige sessão e acesso ao início", async () => {
  auth.mockRejectedValueOnce(new AuthorizationError("AUTHENTICATION_REQUIRED"));
  expect((await get("1")).status).toBe(401);
  obter.mockResolvedValueOnce(null);
  expect((await get("1")).status).toBe(403);
  expect(listar).not.toHaveBeenCalled();
});
it.each(["", "0", "13", "1.5", "2&mes=1"])(
  "rejeita mês inválido %s",
  async (mes) => {
    expect((await get(mes)).status).toBe(400);
    expect(listar).not.toHaveBeenCalled();
  },
);
it("consulta apenas o mês solicitado sem cache", async () => {
  listar.mockResolvedValue([]);
  const res = await get("2");
  expect(res.headers.get("Cache-Control")).toBe("no-store");
  expect(await res.json()).toEqual([]);
  expect(listar).toHaveBeenCalledWith(2);
});
