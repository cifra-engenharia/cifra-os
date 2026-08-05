import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { DashboardContent } from "./dashboard-content";

afterEach(cleanup);

describe("DashboardContent", () => {
  it("exibe resumos sem inventar métricas", () => {
    render(<DashboardContent />);

    expect(
      screen.getByRole("heading", { name: "Dashboard", level: 1 }),
    ).toBeInTheDocument();

    for (const summary of [
      "Contratos ativos",
      "Funcionários",
      "Clientes",
      "Usuários",
    ]) {
      expect(screen.getAllByText(summary).length).toBeGreaterThan(0);
    }

    expect(screen.getAllByText("—")).toHaveLength(4);
    expect(screen.queryByText(/\b\d+[.,]?\d*%?\b/)).not.toBeInTheDocument();
  });

  it("apresenta estados vazios e atalhos desabilitados", () => {
    render(<DashboardContent />);

    expect(
      screen.getByText("Ainda não há indicadores disponíveis"),
    ).toBeInTheDocument();
    expect(screen.getByText("Nenhuma atividade recente")).toBeInTheDocument();

    for (const shortcut of [
      "Usuários",
      "Funcionários",
      "Contratos",
      "Clientes",
    ]) {
      expect(
        screen.getByRole("button", { name: `${shortcut}, em breve` }),
      ).toBeDisabled();
    }
  });
});
