import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import Home from "./(private)/page";

vi.mock("@/modules/gti/catalogo-portais.service", () => ({
  resolverEntradaAutenticada: async () => ({ inicio: "/" }),
}));

describe("Página inicial privada", () => {
  it("renderiza o dashboard dentro do layout privado compartilhado", async () => {
    render(await Home());
    expect(
      screen.getByRole("heading", { name: "Dashboard", level: 1 }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Bem-vindo ao CIFRA OS" }),
    ).toBeInTheDocument();
  });
});
