import { beforeEach, describe, expect, it, vi } from "vitest";

import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";
import { ContratoError } from "@/modules/licitacoes/contratos/contratos.errors";

const mocks = vi.hoisted(() => ({
  requireAllPermissions: vi.fn(),
  export: vi.fn(),
}));

vi.mock("@/modules/auth/authorization/authorization.server", () => ({
  requireAllPermissions: mocks.requireAllPermissions,
}));
vi.mock("@/modules/licitacoes/contratos/runtime", () => ({
  createContratoRuntime: () => ({ contratos: { export: mocks.export } }),
}));

import { GET } from "./route";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.export.mockResolvedValue([]);
});

describe("GET /api/licitacoes/contratos/exportacao", () => {
  it("exige as permissões de consulta e valores, preserva filtros e retorna CSV privado", async () => {
    const response = await GET(
      new Request(
        "http://localhost/api/licitacoes/contratos/exportacao?status=ATIVO&gestorId=gestor-id",
      ),
    );

    expect(mocks.requireAllPermissions).toHaveBeenCalledWith([
      "licitacoes.contratos.visualizar",
      "licitacoes.contratos.visualizar_valores",
    ]);
    expect(mocks.export).toHaveBeenCalledWith({
      status: "ATIVO",
      gestorId: "gestor-id",
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("content-type")).toBe(
      "text/csv; charset=utf-8",
    );
    expect(response.headers.get("content-disposition")).toMatch(
      /^attachment; filename="contratos-\d{4}-\d{2}-\d{2}\.csv"$/,
    );
    await expect(response.text()).resolves.toContain("ID (Código)");
  });

  it("retorna mensagem tratável quando a exportação ultrapassa o limite", async () => {
    mocks.export.mockRejectedValue(
      new ContratoError("CONTRATO_EXPORTACAO_LIMITE_EXCEDIDO"),
    );

    const response = await GET(
      new Request("http://localhost/api/licitacoes/contratos/exportacao"),
    );

    expect(response.status).toBe(422);
    await expect(response.json()).resolves.toEqual({
      mensagem:
        "A exportação possui mais de 10.000 contratos. Refine os filtros e tente novamente.",
    });
  });

  it("bloqueia chamadas diretas sem as permissões exigidas", async () => {
    mocks.requireAllPermissions.mockRejectedValue(
      new AuthorizationError("ACCESS_DENIED"),
    );

    const response = await GET(
      new Request("http://localhost/api/licitacoes/contratos/exportacao"),
    );

    expect(response.status).toBe(403);
    expect(mocks.export).not.toHaveBeenCalled();
  });
});
