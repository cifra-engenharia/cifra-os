import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requirePermissionContext: vi.fn(),
  list: vi.fn(),
  references: vi.fn(),
  presentFuncionario: vi.fn((employee: { id: string }) => ({
    id: employee.id,
  })),
  presentReferences: vi.fn(() => ({ cargos: [], contratos: [] })),
}));

vi.mock("@/modules/auth/authorization/authorization.server", () => ({
  requirePermissionContext: mocks.requirePermissionContext,
}));
vi.mock("@/modules/rh/funcionarios/runtime", () => ({
  createFuncionarioRuntime: () => ({
    funcionarios: { list: mocks.list, references: mocks.references },
  }),
}));
vi.mock("@/modules/rh/funcionarios/funcionarios.presentation", () => ({
  presentFuncionario: mocks.presentFuncionario,
  presentFuncionarioReferences: mocks.presentReferences,
}));

import { GET } from "./route";

beforeEach(() => vi.clearAllMocks());

describe("GET /api/rh-dp/funcionarios", () => {
  it("consulta lista e referências em uma resposta autorizada", async () => {
    mocks.requirePermissionContext.mockResolvedValue({
      user: { tipoUsuario: "ADMIN" },
      permissions: new Set(),
    });
    mocks.list.mockResolvedValue({
      items: [{ id: "funcionario-id" }],
      total: 1,
      pagina: 1,
      totalPages: 1,
      filters: {
        busca: "",
        situacao: "ATIVO",
        cargoId: null,
        contratoId: null,
        pagina: 1,
      },
    });
    mocks.references.mockResolvedValue({ cargos: [], contratos: [] });

    const response = await GET(
      new Request("http://localhost/api/rh-dp/funcionarios?situacao=ATIVO"),
    );

    expect(mocks.list).toHaveBeenCalledWith({ situacao: "ATIVO" });
    expect(mocks.references).toHaveBeenCalledOnce();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    await expect(response.json()).resolves.toEqual(
      expect.objectContaining({
        items: [{ id: "funcionario-id" }],
        references: { cargos: [], contratos: [] },
      }),
    );
  });
});
