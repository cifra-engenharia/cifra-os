import { beforeEach, describe, expect, it, vi } from "vitest";

import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";

const mocks = vi.hoisted(() => ({
  requirePermissionContext: vi.fn(),
  list: vi.fn(),
}));

vi.mock("@/modules/auth/authorization/authorization.server", () => ({
  requirePermissionContext: mocks.requirePermissionContext,
}));
vi.mock("@/modules/admin/configuracoes/runtime", () => ({
  createConfiguracaoRuntime: () => ({
    configuracoes: { list: mocks.list },
  }),
}));

import { GET } from "./route";

beforeEach(() => vi.clearAllMocks());

describe("GET /api/administracao/configuracoes", () => {
  it.each(["REGULAR", "ADMIN"])(
    "reflete edição exclusiva do Admin para %s",
    async (tipoUsuario) => {
      mocks.requirePermissionContext.mockResolvedValue({
        user: { tipoUsuario },
        permissions: new Set(["admin.configuracoes.seguranca"]),
      });
      mocks.list.mockResolvedValue([
        { somenteAdmin: true, permissao: "admin.configuracoes.seguranca" },
      ]);
      const response = await GET();
      expect(await response.json()).toMatchObject({
        items: [{ editavel: tipoUsuario === "ADMIN" }],
      });
    },
  );
  it("protege a leitura e calcula edição pela permissão da definição", async () => {
    mocks.requirePermissionContext.mockResolvedValue({
      user: { tipoUsuario: "REGULAR" },
      permissions: new Set([
        "admin.configuracoes.visualizar",
        "admin.configuracoes.editar",
      ]),
    });
    mocks.list.mockResolvedValue([
      {
        chave: "admin.teste",
        nome: "Teste",
        descricao: "Configuração de teste.",
        tipo: "BOOLEAN",
        valorAtual: true,
        valorPadrao: false,
        validacao: undefined,
        modulo: "ADMIN",
        permissao: "admin.configuracoes.editar",
        aplicacao: "IMEDIATA",
        sobrescrita: true,
        versao: 1,
      },
      {
        chave: "admin.seguranca",
        nome: "Segurança",
        descricao: "Configuração protegida.",
        tipo: "INTEGER",
        valorAtual: 3,
        valorPadrao: 3,
        modulo: "ADMIN",
        permissao: "admin.configuracoes.seguranca",
        aplicacao: "IMEDIATA",
        sobrescrita: false,
        versao: null,
      },
    ]);

    const response = await GET();

    expect(mocks.requirePermissionContext).toHaveBeenCalledWith(
      "admin.configuracoes.visualizar",
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    await expect(response.json()).resolves.toMatchObject({
      items: [{ editavel: true }, { editavel: false }],
    });
  });

  it("não consulta o catálogo quando a autorização falha", async () => {
    mocks.requirePermissionContext.mockRejectedValue(
      new AuthorizationError("ACCESS_DENIED"),
    );

    const response = await GET();

    expect(response.status).toBe(403);
    expect(mocks.list).not.toHaveBeenCalled();
  });
});
