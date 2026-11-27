import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import GtiPage from "@/app/(private)/gti/page";
import PerfisPage from "@/app/(private)/gti/perfis-permissoes/page";
import AcessosPorPerfil from "@/app/(private)/gti/perfis-permissoes/portais/page";
import SelecionarUsuarioPage from "@/app/(private)/gti/usuarios/page";
import AtribuicoesPage from "@/app/(private)/gti/usuarios/[id]/perfis/page";

const {
  requirePage,
  requireAny,
  requirePermission,
  resolve,
  podeVerUsuarios,
  listarPerfis,
} = vi.hoisted(() => ({
  podeVerUsuarios: vi.fn(),
  requirePage: vi.fn(),
  requireAny: vi.fn(),
  requirePermission: vi.fn(),
  resolve: vi.fn(),
  listarPerfis: vi.fn(),
}));
vi.mock("@/modules/admin/page-correlation", () => ({
  requireAdminPagePermission: requirePage,
}));
vi.mock("@/modules/auth/authorization/authorization.server", () => ({
  hasPermission: podeVerUsuarios,
  requirePermission,
}));
vi.mock("@/modules/gti/portal-acessos.http", () => ({
  acessos: { listarPerfis },
}));
vi.mock("@/modules/auth/authorization/runtime", () => ({
  createAuthorizationRuntime: () => ({
    authorization: {
      requireAnyPermission: requireAny,
      resolveEffectivePermissions: resolve,
    },
  }),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(url);
  },
}));

describe("entrada de atribuições do GTI", () => {
  const id = "c1c7eec1-615e-4619-8b49-9244235e4cca";
  afterEach(cleanup);
  beforeEach(() => {
    vi.clearAllMocks();
    podeVerUsuarios.mockResolvedValue(true);
    requirePage.mockImplementation(async (code: string) => {
      if (code !== "admin.usuarios.gerenciar_perfis")
        throw new Error("acesso recusado");
    });
    resolve.mockResolvedValue(new Set(["admin.usuarios.gerenciar_perfis"]));
  });
  it("encaminha o ID selecionado e exige a permissão de atribuição no destino", async () => {
    await expect(
      GtiPage({ searchParams: Promise.resolve({ usuario: id }) }),
    ).rejects.toThrow(`/gti/usuarios/${id}/perfis`);
    expect(requireAny).toHaveBeenCalledWith(
      expect.arrayContaining(["admin.usuarios.gerenciar_perfis"]),
    );
    const page = await AtribuicoesPage({
      params: Promise.resolve({ id }),
      searchParams: Promise.resolve({}),
    });
    expect(requirePage).toHaveBeenCalledWith(
      "admin.usuarios.gerenciar_perfis",
      expect.any(String),
    );
    expect(page.props.id).toBe(id);
    expect(page.props.origem).toBe("gti");
  });
  it.each([
    [["*"], "/gti/portais"],
    [["admin.perfis.visualizar"], "/gti/perfis-permissoes"],
    [["admin.usuarios.gerenciar_perfis"], "/gti/usuarios"],
    [["admin.usuarios.visualizar"], "/gti/usuarios"],
  ])(
    "redireciona a entrada antiga de %j para %s",
    async (permissions, href) => {
      resolve.mockResolvedValue(new Set(permissions));
      await expect(
        GtiPage({ searchParams: Promise.resolve({}) }),
      ).rejects.toThrow(href);
    },
  );
  it("abre no GTI a lista para quem pode consultar usuários sem permissão de atribuição", async () => {
    const page = await SelecionarUsuarioPage({
      searchParams: Promise.resolve({}),
    });
    expect(podeVerUsuarios).toHaveBeenCalledWith("admin.usuarios.visualizar");
    expect(page.props.children.props.origem).toBe("gti");
    expect(requirePage).not.toHaveBeenCalled();
  });

  it("nega acesso à lista quando as duas permissões estão ausentes", async () => {
    podeVerUsuarios.mockResolvedValue(false);
    requirePage.mockRejectedValueOnce(new Error("acesso recusado"));
    await expect(
      SelecionarUsuarioPage({ searchParams: Promise.resolve({}) }),
    ).rejects.toThrow("acesso recusado");
  });
  it("preserva a mensagem de ID inválido quando o endereço antigo é usado", async () => {
    const usuario = "ID & inválido";
    resolve.mockResolvedValue(
      new Set([
        "admin.usuarios.gerenciar_perfis",
        "portais.administracao.visualizar",
      ]),
    );
    podeVerUsuarios.mockResolvedValue(false);
    await expect(
      GtiPage({ searchParams: Promise.resolve({ usuario }) }),
    ).rejects.toThrow(`/gti/usuarios?${new URLSearchParams({ usuario })}`);
    render(
      await SelecionarUsuarioPage({
        searchParams: Promise.resolve({ usuario }),
      }),
    );
    expect(screen.getByRole("textbox", { name: "ID do usuário" })).toHaveValue(
      usuario,
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Informe um ID de usuário válido.",
    );
  });
  it("mantém o atalho de atribuição quando a consulta de acessos por perfil falha", async () => {
    listarPerfis.mockRejectedValueOnce(new Error("falha na consulta"));
    render(await AcessosPorPerfil());
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Não foi possível carregar os perfis.",
    );
    expect(
      screen.getByRole("link", { name: "Atribuir perfis a um usuário" }),
    ).toHaveAttribute("href", "/gti/usuarios");
    expect(requirePermission).toHaveBeenCalledWith("portais.acessos.gerenciar");
  });
  it("preserva a seleção por ID para quem não pode listar usuários", async () => {
    podeVerUsuarios.mockResolvedValue(false);
    await expect(
      SelecionarUsuarioPage({ searchParams: Promise.resolve({ usuario: id }) }),
    ).rejects.toThrow(`/gti/usuarios/${id}/perfis`);
    await expect(
      SelecionarUsuarioPage({ searchParams: Promise.resolve({}) }),
    ).resolves.toBeDefined();
  });
  it("exige autorização de atribuição antes de redirecionar o ID", async () => {
    requirePage.mockRejectedValueOnce(new Error("acesso recusado"));
    await expect(
      SelecionarUsuarioPage({ searchParams: Promise.resolve({ usuario: id }) }),
    ).rejects.toThrow("acesso recusado");
  });
  it.each([
    ["administracao", "administracao"],
    ["//destino.example.test", "gti"],
    [["administracao"], "gti"],
  ])("resolve a origem %j para %s", async (origem, esperada) => {
    const page = await AtribuicoesPage({
      params: Promise.resolve({ id }),
      searchParams: Promise.resolve({ origem }),
    });
    expect(page.props.origem).toBe(esperada);
  });
  it("exige autorização própria para a página de perfis gerais", async () => {
    await expect(PerfisPage()).rejects.toThrow("acesso recusado");
    expect(requirePage).toHaveBeenCalledWith(
      "admin.perfis.visualizar",
      expect.any(String),
    );
  });
  it("retorna ao GTI quando a lista de usuários está restrita", async () => {
    podeVerUsuarios.mockResolvedValue(false);
    const page = await AtribuicoesPage({
      params: Promise.resolve({ id }),
      searchParams: Promise.resolve({ origem: "administracao" }),
    });
    expect(podeVerUsuarios).toHaveBeenCalledWith("admin.usuarios.visualizar");
    expect(page.props.origem).toBe("gti");
  });
  it("reconstrói a busca e a página de usuários somente com filtros da lista", async () => {
    const page = await AtribuicoesPage({
      params: Promise.resolve({ id }),
      searchParams: Promise.resolve({
        origem: "administracao",
        busca: "Nome & Silva",
        pagina: "3",
        status: "ATIVO",
        tipo: "TODOS",
        acao: "criar",
        retorno: "//outro",
      }),
    });
    expect(page.props.origem).toBe("administracao");
    expect(page.props.filtros).toBe(
      "busca=Nome+%26+Silva&status=ATIVO&pagina=3",
    );
  });
});
