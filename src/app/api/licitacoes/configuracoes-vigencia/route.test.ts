import { beforeEach, describe, expect, it, vi } from "vitest";

import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";

const mocks = vi.hoisted(() => ({
  requirePermissionContext: vi.fn(),
  getConfiguration: vi.fn(),
}));

vi.mock("@/modules/auth/authorization/authorization.server", () => ({
  requirePermissionContext: mocks.requirePermissionContext,
}));
vi.mock("@/modules/licitacoes/vigencia/runtime", () => ({
  createVigenciaRuntime: () => ({
    vigencia: { getConfiguration: mocks.getConfiguration },
  }),
}));

import { GET } from "./route";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requirePermissionContext.mockResolvedValue({
    user: { tipoUsuario: "REGULAR" },
    permissions: new Set(["licitacoes.configuracoes_vigencia.visualizar"]),
  });
  mocks.getConfiguration.mockResolvedValue({
    configuracao: { status: "VALIDA", problemas: [] },
    faixas: [
      {
        id: "faixa-1",
        ordem: 1,
        diasMin: 0,
        diasMax: 30,
        statusVigencia: "A_VENCER",
        semaforo: "AMARELO",
        ativo: true,
        versao: 2,
      },
    ],
  });
});

describe("GET /api/licitacoes/configuracoes-vigencia", () => {
  it("protege a leitura e retorna configuração, versões e capacidade de edição", async () => {
    const response = await GET();

    expect(mocks.requirePermissionContext).toHaveBeenCalledWith(
      "licitacoes.configuracoes_vigencia.visualizar",
    );
    expect(mocks.getConfiguration).toHaveBeenCalledOnce();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    await expect(response.json()).resolves.toEqual({
      faixas: [
        {
          id: "faixa-1",
          ordem: 1,
          diasMin: 0,
          diasMax: 30,
          statusVigencia: "A_VENCER",
          semaforo: "AMARELO",
          ativo: true,
          versao: 2,
        },
      ],
      configuracao: { status: "VALIDA", problemas: [] },
      canEdit: false,
    });
  });

  it("libera os controles somente com a permissão de edição", async () => {
    mocks.requirePermissionContext.mockResolvedValue({
      user: { tipoUsuario: "REGULAR" },
      permissions: new Set([
        "licitacoes.configuracoes_vigencia.visualizar",
        "licitacoes.configuracoes_vigencia.editar",
      ]),
    });

    const response = await GET();

    await expect(response.json()).resolves.toMatchObject({ canEdit: true });
  });

  it("não entrega as faixas sem permissão de visualização", async () => {
    mocks.requirePermissionContext.mockRejectedValue(
      new AuthorizationError("ACCESS_DENIED"),
    );

    const response = await GET();

    expect(response.status).toBe(403);
    expect(mocks.getConfiguration).not.toHaveBeenCalled();
  });
});
