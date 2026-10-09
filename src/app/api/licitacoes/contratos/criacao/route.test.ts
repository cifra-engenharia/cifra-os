import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";

const mocks = vi.hoisted(() => ({
  requireAllPermissions: vi.fn(),
  creationContext: vi.fn(),
}));
vi.mock("@/modules/auth/authorization/authorization.server", () => ({
  requireAllPermissions: mocks.requireAllPermissions,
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
  mocks.creationContext.mockResolvedValue({
    references: { estados: [], clientes: [], gestores: [], diretores: [] },
  });
});

describe("GET /api/licitacoes/contratos/criacao", () => {
  it("exige autorização composta e retorna somente referências de cadastro", async () => {
    const response = await GET();
    expect(mocks.requireAllPermissions).toHaveBeenCalledWith([
      "licitacoes.contratos.criar",
      "licitacoes.contratos.editar_valor",
    ]);
    await expect(response.json()).resolves.toEqual({
      references: { estados: [], clientes: [], gestores: [], diretores: [] },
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
