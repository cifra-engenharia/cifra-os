import { beforeEach, describe, expect, it, vi } from "vitest";

import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";

const mocks = vi.hoisted(() => ({
  requirePermissionContext: vi.fn(),
  list: vi.fn(),
}));

vi.mock("@/modules/auth/authorization/authorization.server", () => ({
  requirePermissionContext: mocks.requirePermissionContext,
}));
vi.mock("@/modules/rh/cargos/runtime", () => ({
  createCargoRuntime: () => ({ cargos: { list: mocks.list } }),
}));

import { GET } from "./route";

beforeEach(() => vi.clearAllMocks());

describe("GET /api/rh-dp/cargos", () => {
  it("autoriza, aplica filtros e devolve resposta privada", async () => {
    mocks.requirePermissionContext.mockResolvedValue({
      user: { tipoUsuario: "ADMIN" },
      permissions: new Set(),
    });
    mocks.list.mockResolvedValue({
      items: [
        {
          id: "cargo-id",
          nome: "Analista",
          categoria: "ADMINISTRATIVO",
          ativo: true,
          versao: 1,
        },
      ],
      total: 1,
      pagina: 2,
      totalPages: 3,
      filters: { busca: "ana", status: "ATIVO", pagina: 2 },
    });

    const response = await GET(
      new Request(
        "http://localhost/api/rh-dp/cargos?busca=ana&status=ATIVO&pagina=2",
      ),
    );

    expect(mocks.list).toHaveBeenCalledWith({
      busca: "ana",
      status: "ATIVO",
      pagina: "2",
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    await expect(response.json()).resolves.toEqual(
      expect.objectContaining({ total: 1, pagina: 2 }),
    );
  });

  it("bloqueia chamada direta sem permissão", async () => {
    mocks.requirePermissionContext.mockRejectedValue(
      new AuthorizationError("ACCESS_DENIED"),
    );

    const response = await GET(
      new Request("http://localhost/api/rh-dp/cargos"),
    );

    expect(response.status).toBe(403);
    expect(mocks.list).not.toHaveBeenCalled();
  });
});
