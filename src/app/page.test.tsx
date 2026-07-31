import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { HomeContent } from "./home-content";

describe("Página inicial", () => {
  it("preserva o conteúdo inicial do CIFRA OS", () => {
    render(<HomeContent />);

    expect(
      screen.getByRole("heading", { name: "CIFRA OS" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Fundação inicial do projeto")).toBeInTheDocument();
  });
});
