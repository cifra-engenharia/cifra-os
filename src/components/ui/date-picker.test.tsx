import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { DatePicker } from "./date-picker";

describe("DatePicker", () => {
  it("mantém o valor do formulário no formato ISO", () => {
    render(
      <DatePicker
        name="dataNascimento"
        label="Data de nascimento"
        defaultValue="1990-05-21"
        required
      />,
    );

    expect(
      screen.getByRole("button", { name: "Data de nascimento" }),
    ).toHaveTextContent("21/05/1990");
    expect(screen.getByDisplayValue("1990-05-21")).toHaveAttribute(
      "name",
      "dataNascimento",
    );
  });

  it("abre o calendário com seletores de mês e ano, sem setas", async () => {
    const user = userEvent.setup();
    render(
      <DatePicker
        name="dataAdmissao"
        label="Data de admissão"
        defaultValue="2026-08-06"
      />,
    );

    await user.click(screen.getByRole("button", { name: "Data de admissão" }));

    expect(screen.getByRole("grid")).toBeInTheDocument();
    const [monthSelect, yearSelect] = screen.getAllByRole("combobox");
    expect(monthSelect).toBeInTheDocument();
    expect(yearSelect).toBeInTheDocument();
    expect(monthSelect?.parentElement?.parentElement).toHaveClass(
      "grid",
      "grid-cols-[7rem_5rem]",
    );
    expect(monthSelect?.parentElement).toHaveClass(
      "flex",
      "w-full",
      "whitespace-nowrap",
    );
    expect(yearSelect?.parentElement).toHaveClass(
      "flex",
      "w-full",
      "whitespace-nowrap",
    );
    expect(monthSelect?.nextElementSibling).toHaveClass(
      "flex",
      "w-full",
      "items-center",
      "justify-between",
    );
    expect(yearSelect?.nextElementSibling).toHaveClass(
      "flex",
      "w-full",
      "items-center",
      "justify-between",
    );
    expect(
      screen.queryByRole("button", { name: /previous month/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /next month/i }),
    ).not.toBeInTheDocument();
  });
});
