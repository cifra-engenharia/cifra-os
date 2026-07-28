import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import Home from "@/app/page";

describe("Página inicial", () => {
  it("apresenta a fundação inicial do ERP CIFRA", () => {
    render(<Home />);

    expect(
      screen.getByRole("heading", { name: "ERP CIFRA" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Fundação inicial do projeto")).toBeInTheDocument();
  });
});
