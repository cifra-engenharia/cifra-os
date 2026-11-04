import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";
const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn(),
  hasPermission: vi.fn(),
  detail: vi.fn(),
}));
vi.mock("@/modules/auth/authorization/authorization.server", () => ({
  requirePermission: mocks.requirePermission,
  hasPermission: mocks.hasPermission,
}));
vi.mock("@/modules/admin/usuarios/runtime", () => ({
  createUsuarioRuntime: () => ({ usuarios: { detail: mocks.detail } }),
}));
import { GET } from "./route";
const actorId = "10000000-0000-4000-8000-000000000001",
  targetId = "10000000-0000-4000-8000-000000000002";
const detail = () => ({
  usuario: {
    id: targetId,
    email: "pessoa@empresa.test",
    tipoUsuario: "REGULAR",
    status: "ATIVO",
    bloqueioTecnicoEmail: false,
    funcionario: null,
    perfis: [],
    redefinicoesRecebidas: [],
  },
  historico: [],
  todasPermissoes: [],
});
const get = () =>
  GET(new Request("http://localhost/"), {
    params: Promise.resolve({ id: targetId }),
  });
beforeEach(() => {
  vi.resetAllMocks();
  mocks.requirePermission.mockResolvedValue({
    usuarioId: actorId,
    tipoUsuario: "ADMIN",
  });
  mocks.hasPermission.mockResolvedValue(true);
  mocks.detail.mockResolvedValue(detail());
});
describe("capacidade de redefinição no detalhe", () => {
  it("expõe ação autorizada sem campos internos", async () => {
    const response = await get();
    expect(await response.json()).toMatchObject({
      capabilities: { redefinirSenha: true },
    });
    expect(mocks.hasPermission).toHaveBeenCalledWith(
      "admin.usuarios.redefinir_senha",
    );
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });
  it.each(["SEM_PERMISSAO", "PROPRIO", "ADMIN", "INATIVO", "BLOQUEADO"])(
    "oculta ação: %s",
    async (condition) => {
      const data = detail();
      if (condition === "SEM_PERMISSAO")
        mocks.hasPermission.mockResolvedValue(false);
      if (condition === "PROPRIO")
        mocks.requirePermission.mockResolvedValue({ usuarioId: targetId });
      if (condition === "ADMIN") data.usuario.tipoUsuario = "ADMIN";
      if (condition === "INATIVO") data.usuario.status = "INATIVO";
      if (condition === "BLOQUEADO") data.usuario.bloqueioTecnicoEmail = true;
      mocks.detail.mockResolvedValue(data);
      expect(await (await get()).json()).toMatchObject({
        capabilities: { redefinirSenha: false },
      });
    },
  );
  it("visualizar continua obrigatório e não é concedido pela permissão de redefinir", async () => {
    mocks.requirePermission.mockRejectedValue(
      new AuthorizationError("ACCESS_DENIED"),
    );
    expect((await get()).status).toBe(403);
    expect(mocks.detail).not.toHaveBeenCalled();
  });
});
