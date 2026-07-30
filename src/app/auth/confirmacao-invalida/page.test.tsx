import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import InvalidConfirmationPage from "./page";

describe("página de confirmação inválida", () => {
  it("exibe uma mensagem genérica e oferece retorno ao login", () => {
    render(<InvalidConfirmationPage />);

    expect(
      screen.getByRole("heading", {
        name: "Não foi possível confirmar o acesso",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Voltar ao login" }),
    ).toHaveAttribute("href", "/login");
    expect(document.body.textContent).not.toMatch(
      /expirou|já foi usado|usuário existe|funcionário/i,
    );
  });
});
