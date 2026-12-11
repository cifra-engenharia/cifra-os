import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import Home from "./(private)/page";

const requireLotacao = vi.hoisted(() => vi.fn());

vi.mock("@/modules/auth/lotacao/lotacao.server", () => ({
  requireLotacao,
}));
vi.mock("@/modules/mapa-usuarios/components/inicio-mapa-view", () => ({
  InicioMapaView: () => <div data-testid="inicio-mapa-view">Mapa inicial</div>,
}));

describe("Página inicial privada", () => {
  it("exige lotação e renderiza a tela de mapa diretamente na raiz", async () => {
    const view = await Home();
    expect(requireLotacao).toHaveBeenCalledOnce();
    render(view);
    expect(screen.getByTestId("inicio-mapa-view")).toBeInTheDocument();
  });
});
