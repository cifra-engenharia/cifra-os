import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { requirePrivateRouteAccess } = vi.hoisted(() => ({
  requirePrivateRouteAccess: vi.fn(),
}));

vi.mock("@/modules/auth/session/private-route.server", () => ({
  requirePrivateRouteAccess,
}));

import Home from "./page";

beforeEach(() => {
  requirePrivateRouteAccess.mockReset();
  requirePrivateRouteAccess.mockResolvedValue({
    status: "AUTORIZADO",
    usuarioId: "usuario-interno",
    tipoUsuario: "ADMIN",
    identificacao: "a***@cifraengenharia.com.br",
  });
});

describe("Página inicial privada", () => {
  it("preserva a proteção e renderiza o dashboard autenticado", async () => {
    render(await Home());

    expect(requirePrivateRouteAccess).toHaveBeenCalledOnce();
    expect(
      screen.getByRole("heading", { name: "Dashboard", level: 1 }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Bem-vindo ao CIFRA OS" }),
    ).toBeInTheDocument();
    expect(
      screen.getAllByText("a***@cifraengenharia.com.br").length,
    ).toBeGreaterThan(0);
  });
});
