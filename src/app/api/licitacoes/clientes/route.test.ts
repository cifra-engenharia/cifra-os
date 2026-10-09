import { beforeEach, describe, expect, it, vi } from "vitest";

import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";

const mocks = vi.hoisted(() => ({
  requirePermissionContext: vi.fn(),
  list: vi.fn(),
}));

vi.mock("@/modules/auth/authorization/authorization.server", () => ({
  requirePermissionContext: mocks.requirePermissionContext,
}));
vi.mock("@/modules/licitacoes/clientes/runtime", () => ({
  createClienteRuntime: () => ({ clientes: { list: mocks.list } }),
}));

import { GET } from "./route";

beforeEach(() => vi.clearAllMocks());

describe("GET /api/licitacoes/clientes", () => {
  it("autoriza, aplica filtros e devolve resposta privada", async () => {
    mocks.requirePermissionContext.mockResolvedValue({
      user: { tipoUsuario: "ADMIN" },
      permissions: new Set(),
    });
    mocks.list.mockResolvedValue({
      items: [
        {
          id: "cliente-id",
          nome: "Companhia de Saneamento",
          cnpj: "11222333000181",
          ativo: true,
          versao: 1,
        },
      ],
      total: 1,
      pagina: 2,
      totalPages: 3,
      filters: { busca: "companhia", status: "ATIVO", pagina: 2 },
    });

    const response = await GET(
      new Request(
        "http://localhost/api/licitacoes/clientes?busca=companhia&status=ATIVO&pagina=2",
      ),
    );

    expect(mocks.list).toHaveBeenCalledWith({
      busca: "companhia",
      status: "ATIVO",
      pagina: "2",
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    await expect(response.json()).resolves.toEqual(
      expect.objectContaining({
        total: 1,
        pagina: 2,
        items: [expect.objectContaining({ cnpj: "11222333000181" })],
      }),
    );
  });

  it("bloqueia chamada direta sem permissão", async () => {
    mocks.requirePermissionContext.mockRejectedValue(
      new AuthorizationError("ACCESS_DENIED"),
    );

    const response = await GET(
      new Request("http://localhost/api/licitacoes/clientes"),
    );

    expect(response.status).toBe(403);
    expect(mocks.list).not.toHaveBeenCalled();
  });

  it("expõe somente as capacidades efetivamente concedidas ao usuário regular", async () => {
    mocks.requirePermissionContext.mockResolvedValue({
      user: { tipoUsuario: "REGULAR" },
      permissions: new Set([
        "licitacoes.clientes.visualizar",
        "licitacoes.clientes.editar",
      ]),
    });
    mocks.list.mockResolvedValue({
      items: [],
      total: 0,
      pagina: 1,
      totalPages: 1,
      filters: { busca: "", status: "TODOS", pagina: 1 },
    });

    const response = await GET(
      new Request("http://localhost/api/licitacoes/clientes"),
    );

    await expect(response.json()).resolves.toMatchObject({
      capabilities: {
        criar: false,
        editar: true,
        inativar: false,
        reativar: false,
      },
    });
  });
});
