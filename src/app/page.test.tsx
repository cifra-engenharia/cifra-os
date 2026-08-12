import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import Home from "./(private)/page";

describe("Página inicial privada", () => {
  it("renderiza o dashboard dentro do layout privado compartilhado", () => {
    render(<Home />);
    expect(
      screen.getByRole("heading", { name: "Dashboard", level: 1 }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Bem-vindo ao CIFRA OS" }),
    ).toBeInTheDocument();
  });
});
