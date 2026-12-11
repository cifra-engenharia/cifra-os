import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";
import AcessoNegadoPage, {
  metadata,
} from "@/app/(private)/administracao/acesso-negado/page";
import UsuariosAdministracaoPage from "@/app/(private)/administracao/usuarios/page";

const mocks = vi.hoisted(() => ({
  authorize: vi.fn(),
  redirect: vi.fn(),
  content: vi.fn(),
}));
vi.mock("next/headers", () => ({
  headers: vi.fn().mockResolvedValue(new Headers()),
}));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/modules/auth/authorization/authorization.server", () => ({
  requirePermission: mocks.authorize,
}));
vi.mock("@/modules/admin/usuarios/components/usuarios-query-page", () => ({
  UsuariosQueryPage: () => {
    mocks.content();
    return <p>Consulta protegida</p>;
  },
}));

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "info").mockImplementation(() => {});
  mocks.redirect.mockImplementation(() => {
    throw new Error("NEXT_REDIRECT");
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("apresentação da recusa administrativa", () => {
  it("interrompe a página protegida antes de renderizar sua consulta", async () => {
    mocks.authorize.mockRejectedValueOnce(
      new AuthorizationError("ACCESS_DENIED"),
    );
    await expect(UsuariosAdministracaoPage()).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.authorize).toHaveBeenCalledExactlyOnceWith(
      "admin.usuarios.visualizar",
    );
    expect(mocks.redirect).toHaveBeenCalledExactlyOnceWith(
      "/administracao/acesso-negado",
    );
    expect(mocks.content).not.toHaveBeenCalled();
  });

  it("mantém a consulta disponível após autorização", async () => {
    mocks.authorize.mockResolvedValueOnce({ id: "executor" });
    render(await UsuariosAdministracaoPage());
    expect(screen.getByText("Consulta protegida")).toBeInTheDocument();
    expect(mocks.redirect).not.toHaveBeenCalled();
  });

  it("apresenta recusa genérica com título e saída segura sem consultar dados", () => {
    render(<AcessoNegadoPage />);
    expect(
      screen.getByRole("heading", { level: 1, name: "Acesso negado" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Você não tem permissão/)).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Voltar para Portais" }),
    ).toHaveAttribute("href", "/portais");
    expect(metadata.title).toBe("Acesso negado | CIFRA OS");
    expect(mocks.authorize).not.toHaveBeenCalled();
    expect(mocks.content).not.toHaveBeenCalled();
  });
});
