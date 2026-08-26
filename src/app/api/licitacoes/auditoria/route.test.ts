import { beforeEach, describe, expect, it, vi } from "vitest";

import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";

const mocks = vi.hoisted(() => ({
  requirePermissionContext: vi.fn(),
  list: vi.fn(),
}));

vi.mock("@/modules/auth/authorization/authorization.server", () => ({
  requirePermissionContext: mocks.requirePermissionContext,
}));
vi.mock("@/modules/licitacoes/auditoria/runtime", () => ({
  createAuditoriaRuntime: () => ({ auditoria: { list: mocks.list } }),
}));

import { GET } from "./route";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.list.mockResolvedValue({
    items: [],
    total: 0,
    pagina: 1,
    totalPages: 1,
    filters: {},
    references: { usuarios: [], entidades: [], acoes: [], contratos: [] },
  });
});

describe("GET /api/licitacoes/auditoria", () => {
  it("bloqueia quem não possui a permissão de Auditoria de Licitações", async () => {
    mocks.requirePermissionContext.mockRejectedValue(
      new AuthorizationError("ACCESS_DENIED"),
    );

    const response = await GET(
      new Request("http://localhost/api/licitacoes/auditoria"),
    );

    expect(response.status).toBe(403);
    expect(mocks.list).not.toHaveBeenCalled();
  });

  it("não libera valores com a permissão de auditoria isolada", async () => {
    mocks.requirePermissionContext.mockResolvedValue({
      user: { tipoUsuario: "REGULAR" },
      permissions: new Set(["auditoria.visualizar_licitacoes"]),
    });

    const response = await GET(
      new Request(
        "http://localhost/api/licitacoes/auditoria?entidade=CONTRATO",
      ),
    );

    expect(mocks.requirePermissionContext).toHaveBeenCalledWith(
      "auditoria.visualizar_licitacoes",
    );
    expect(mocks.list).toHaveBeenCalledWith(
      { entidade: "CONTRATO" },
      { includeFinancial: false },
    );
    await expect(response.json()).resolves.toMatchObject({
      canViewFinancial: false,
    });
  });

  it("libera valores somente com as duas permissões", async () => {
    mocks.requirePermissionContext.mockResolvedValue({
      user: { tipoUsuario: "REGULAR" },
      permissions: new Set([
        "auditoria.visualizar_licitacoes",
        "licitacoes.contratos.visualizar_valores",
      ]),
    });

    const response = await GET(
      new Request("http://localhost/api/licitacoes/auditoria"),
    );

    expect(mocks.list).toHaveBeenCalledWith({}, { includeFinancial: true });
    await expect(response.json()).resolves.toMatchObject({
      canViewFinancial: true,
    });
  });
});
