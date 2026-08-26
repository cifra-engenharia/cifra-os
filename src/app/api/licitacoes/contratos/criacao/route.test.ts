import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";

const mocks = vi.hoisted(() => ({
  requireAllPermissions: vi.fn(),
  hasPermission: vi.fn(),
  creationContext: vi.fn(),
}));
vi.mock("@/modules/auth/authorization/authorization.server", () => ({
  requireAllPermissions: mocks.requireAllPermissions,
  hasPermission: mocks.hasPermission,
}));
vi.mock("@/modules/licitacoes/contratos/runtime", () => ({
  createContratoRuntime: () => ({
    contratos: { creationContext: mocks.creationContext },
  }),
}));
import { GET } from "./route";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireAllPermissions.mockResolvedValue({ usuarioId: "usuario" });
  mocks.hasPermission.mockResolvedValue(false);
  mocks.creationContext.mockResolvedValue({
    references: { estados: [], clientes: [], gestores: [], diretores: [] },
    vigenciaConfiguration: { status: "VALIDA", problemas: [] },
  });
});

describe("GET /api/licitacoes/contratos/criacao", () => {
  it("exige autorização composta e informa capacidade de configurar vigência", async () => {
    mocks.hasPermission.mockResolvedValue(true);
    const response = await GET();
    expect(mocks.requireAllPermissions).toHaveBeenCalledWith([
      "licitacoes.contratos.criar",
      "licitacoes.contratos.editar_valor",
    ]);
    await expect(response.json()).resolves.toMatchObject({
      canConfigureVigencia: true,
      vigenciaConfiguration: { status: "VALIDA" },
    });
  });

  it.each(["criar", "editar valores"])(
    "bloqueia quando faltar a permissão de %s",
    async () => {
      mocks.requireAllPermissions.mockRejectedValue(
        new AuthorizationError("ACCESS_DENIED"),
      );
      const response = await GET();
      expect(response.status).toBe(403);
      expect(mocks.creationContext).not.toHaveBeenCalled();
    },
  );
});
