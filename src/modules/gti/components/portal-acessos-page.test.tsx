import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import PortaisDoPerfil from "@/app/(private)/gti/perfis-permissoes/[id]/portais/page";
import AcessosPorPerfil from "@/app/(private)/gti/perfis-permissoes/portais/page";
import PerfisDoPortal from "@/app/(private)/gti/portais/[id]/perfis/page";
import { ADMIN_NAVIGATION_PERMISSIONS } from "@/modules/admin/navigation/admin-navigation.permissions";
import { gerenciarAcessos, permissoesAcessos } from "../portal-acessos.service";
import { visualizar } from "../portais.service";
import { PortalAcessosPage } from "./portal-acessos-page";

const { hasPermission, requireAnyPermission, obter, listarPerfis } = vi.hoisted(
  () => ({
    hasPermission: vi.fn(),
    requireAnyPermission: vi.fn(),
    obter: vi.fn(),
    listarPerfis: vi.fn(),
  }),
);

vi.mock("@/modules/auth/authorization/authorization.server", () => ({
  hasPermission,
  requireAnyPermission,
  requirePermission: vi.fn(),
}));
vi.mock("../portal-acessos.http", () => ({
  acessos: { obter, listarPerfis },
}));
vi.mock("./portal-acessos-editor", () => ({
  PortalAcessosEditor: () => null,
}));

const id = "c1c7eec1-615e-4619-8b49-9244235e4cca";
const perfisVisualizar = ADMIN_NAVIGATION_PERMISSIONS.perfisVisualizar;

beforeEach(() => {
  vi.clearAllMocks();
  obter.mockResolvedValue({});
});
afterEach(cleanup);

describe("retorno contextual dos acessos aos portais", () => {
  it.each([
    ["portal", "portal", [visualizar], `/gti/portais/${id}`],
    ["portal", "portal", [gerenciarAcessos], "/gti/portais"],
    ["portal", "portais", [visualizar], "/gti/portais"],
    ["portal", undefined, [gerenciarAcessos], "/gti/portais"],
    [
      "perfil",
      "perfis",
      [visualizar, perfisVisualizar],
      "/gti/perfis-permissoes",
    ],
    ["perfil", "perfis", [gerenciarAcessos], "/gti/perfis-permissoes/portais"],
    [
      "perfil",
      "seletor",
      [gerenciarAcessos, perfisVisualizar],
      "/gti/perfis-permissoes/portais",
    ],
    [
      "perfil",
      "seletor",
      [visualizar, perfisVisualizar],
      "/gti/perfis-permissoes",
    ],
    ["perfil", "portais", [gerenciarAcessos, perfisVisualizar], "/gti/portais"],
    ["perfil", undefined, [gerenciarAcessos], "/gti/perfis-permissoes/portais"],
    ["perfil", undefined, [visualizar], "/gti/portais"],
    ["perfil", "https://externo.example", [visualizar], "/gti/portais"],
    ["portal", ["portal", "portais"], [visualizar], "/gti/portais"],
  ] as const)(
    "resolve o retorno do eixo %s com origem %s conforme as permissões %j",
    async (eixo, origem, permissoes, destino) => {
      hasPermission.mockImplementation(async (permissao: string) =>
        permissoes.some((possui) => possui === permissao),
      );
      render(
        await PortalAcessosPage({
          eixo,
          id,
          origem:
            typeof origem === "string" || origem === undefined
              ? origem
              : [...origem],
        }),
      );
      expect(screen.getByRole("link", { name: /Voltar/ })).toHaveAttribute(
        "href",
        destino,
      );
      expect(requireAnyPermission).toHaveBeenCalledWith(permissoesAcessos);
      expect(obter).toHaveBeenCalledWith(
        { eixo, id },
        permissoes.some((permissao) => permissao === gerenciarAcessos),
      );
    },
  );

  it("encaminha a origem das rotas e permite voltar ao seletor", async () => {
    listarPerfis.mockResolvedValue([{ id, nome: "Operador", ativo: true }]);
    render(await AcessosPorPerfil());
    expect(
      screen.getByRole("link", { name: "Operador Ativo" }),
    ).toHaveAttribute(
      "href",
      `/gti/perfis-permissoes/${id}/portais?origem=seletor`,
    );
    expect(screen.getByText("Ativo")).toHaveAttribute("data-slot", "badge");

    const params = Promise.resolve({ id });
    const porPerfil = await PortaisDoPerfil({
      params,
      searchParams: Promise.resolve({ origem: "seletor" }),
    });
    expect(porPerfil.props).toEqual({ eixo: "perfil", id, origem: "seletor" });
    const porPortal = await PerfisDoPortal({
      params,
      searchParams: Promise.resolve({ origem: "portal" }),
    });
    expect(porPortal.props).toEqual({ eixo: "portal", id, origem: "portal" });
  });
});
