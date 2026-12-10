import { beforeEach, describe, expect, it, vi } from "vitest";

import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";

const mocks = vi.hoisted(() => ({
  user: vi.fn(),
  permissions: vi.fn(),
  lotacao: vi.fn(),
  portais: vi.fn(),
  contratos: vi.fn(),
}));

vi.mock("@/modules/auth/authorization/runtime", () => ({
  createAuthorizationRuntime: async () => ({
    authorization: {
      requireAuthenticatedUser: mocks.user,
      resolveEffectivePermissions: mocks.permissions,
    },
  }),
}));
vi.mock("@/modules/auth/lotacao/lotacao.server", () => ({
  lotacao: { obter: mocks.lotacao },
}));
vi.mock("@/modules/gti/catalogo-portais.service", () => ({
  buscarPortaisCatalogo: mocks.portais,
}));
vi.mock("@/modules/licitacoes/contratos/runtime", () => ({
  createContratoRuntime: () => ({
    buscarResumos: mocks.contratos,
  }),
}));

import { POST } from "./route";

function buscar(termo: unknown) {
  return POST(
    new Request("http://localhost/api/busca", {
      method: "POST",
      body: JSON.stringify({ termo }),
    }),
  );
}

describe("POST /api/busca", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.user.mockResolvedValue({
      usuarioId: "leitor",
      tipoUsuario: "REGULAR",
    });
    mocks.permissions.mockResolvedValue(new Set());
    mocks.lotacao.mockResolvedValue("PE");
    mocks.portais.mockResolvedValue([
      {
        titulo: "Portal Operacional",
        contexto: "Pernambuco · Operacional",
        href: "/portais/pernambuco/operacional/id",
        miniatura: {
          endereco: "https://example.test/portal.png",
          tipo: "PAINEIS_BI",
        },
      },
    ]);
    mocks.contratos.mockResolvedValue([]);
  });

  it("consulta só portais quando a conta tem apenas Portais básicos", async () => {
    const response = await buscar(" Portal ");
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await response.json()).toEqual({
      contratos: [],
      portais: [
        {
          titulo: "Portal Operacional",
          contexto: "Pernambuco · Operacional",
          href: "/portais/pernambuco/operacional/id",
          miniatura: {
            endereco: "https://example.test/portal.png",
            tipo: "PAINEIS_BI",
          },
        },
      ],
    });
    expect(mocks.portais).toHaveBeenCalledWith(
      { usuarioId: "leitor", tipoUsuario: "REGULAR" },
      "PE",
      "Portal",
      5,
    );
    expect(mocks.contratos).not.toHaveBeenCalled();
  });

  it("consulta contratos autorizados usando somente título, código e destino", async () => {
    mocks.permissions.mockResolvedValue(
      new Set(["licitacoes.contratos.visualizar"]),
    );
    mocks.contratos.mockResolvedValue([
      {
        id: "abc",
        nomeFantasia: "Obra",
        codigo: "001",
        valorContratual: "100",
      },
    ]);
    const response = await buscar("Obra");
    expect((await response.json()).contratos).toEqual([
      { titulo: "Obra", contexto: "001", href: "/licitacoes/contratos/abc" },
    ]);
    expect(mocks.contratos).toHaveBeenCalledWith("Obra", 5);
  });

  it.each([" ", "x", "x".repeat(101), 123])(
    "recusa termo inválido %s",
    async (termo) => {
      expect((await buscar(termo)).status).toBe(400);
      expect(mocks.portais).not.toHaveBeenCalled();
      expect(mocks.contratos).not.toHaveBeenCalled();
    },
  );

  it("identifica contratos antigos mesmo sem nome fantasia ou código", async () => {
    mocks.permissions.mockResolvedValue(
      new Set(["licitacoes.contratos.visualizar"]),
    );
    mocks.contratos.mockResolvedValue([
      { id: "antigo", nomeFantasia: null, codigo: null, contrato: "Obra 123" },
    ]);
    const response = await buscar("Obra");
    expect((await response.json()).contratos).toEqual([
      { titulo: "Obra 123", href: "/licitacoes/contratos/antigo" },
    ]);
  });

  it("recusa contexto desatualizado sem consultar registros", async () => {
    mocks.user.mockRejectedValue(
      new AuthorizationError("ACCESS_CONTEXT_CHANGED"),
    );
    expect((await buscar("portal")).status).toBe(409);
    expect(mocks.portais).not.toHaveBeenCalled();
    expect(mocks.contratos).not.toHaveBeenCalled();
  });

  it("recusa sessão ausente sem consultar registros", async () => {
    mocks.user.mockRejectedValue(
      new AuthorizationError("AUTHENTICATION_REQUIRED"),
    );
    expect((await buscar("portal")).status).toBe(401);
    expect(mocks.portais).not.toHaveBeenCalled();
    expect(mocks.contratos).not.toHaveBeenCalled();
  });
});
