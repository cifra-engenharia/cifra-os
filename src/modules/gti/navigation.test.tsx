import { beforeEach, describe, expect, it, vi } from "vitest";
import GtiPage from "@/app/(private)/gti/page";
import PerfisPage from "@/app/(private)/gti/perfis-permissoes/page";
import AtribuicoesPage from "@/app/(private)/gti/usuarios/[id]/perfis/page";

const { requirePage, requireAny, resolve } = vi.hoisted(() => ({
  requirePage: vi.fn(),
  requireAny: vi.fn(),
  resolve: vi.fn(),
}));
vi.mock("@/modules/admin/page-correlation", () => ({
  requireAdminPagePermission: requirePage,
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
  beforeEach(() => {
    vi.clearAllMocks();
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
    const page = await AtribuicoesPage({ params: Promise.resolve({ id }) });
    expect(requirePage).toHaveBeenCalledWith(
      "admin.usuarios.gerenciar_perfis",
      expect.any(String),
    );
    expect(page.props.id).toBe(id);
  });
  it("exige autorização própria para a página de perfis gerais", async () => {
    await expect(PerfisPage()).rejects.toThrow("acesso recusado");
    expect(requirePage).toHaveBeenCalledWith(
      "admin.perfis.visualizar",
      expect.any(String),
    );
  });
});
