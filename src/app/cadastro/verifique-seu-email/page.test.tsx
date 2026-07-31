import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import VerifiqueSeuEmailPage from "./page";

describe("VerifiqueSeuEmailPage", () => {
  it("orienta sobre confirmação sem exibir e-mail completo", () => {
    render(<VerifiqueSeuEmailPage />);

    expect(
      screen.getByRole("heading", { name: "Verifique seu e-mail" }),
    ).toBeVisible();
    expect(screen.getByText(/caixa de spam/i)).toBeVisible();
    expect(
      screen.getByRole("link", { name: "Voltar ao login" }),
    ).toHaveAttribute("href", "/login");
    expect(document.body.textContent).not.toMatch(
      /[A-Z0-9._%+-]+@[A-Z0-9.-]+/i,
    );
  });
});
