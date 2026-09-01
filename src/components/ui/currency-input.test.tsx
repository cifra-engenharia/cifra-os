import "@testing-library/jest-dom/vitest";
import type { FormEvent } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CurrencyInput } from "./currency-input";

afterEach(cleanup);

describe("CurrencyInput", () => {
  it("formata a digitação em Real e submete o decimal normalizado", async () => {
    const browserUser = userEvent.setup();
    const onSubmit = vi.fn((event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      return Object.fromEntries(new FormData(event.currentTarget));
    });

    render(
      <form onSubmit={onSubmit}>
        <CurrencyInput label="Valor contratual" name="valorContratual" />
        <button type="submit">Salvar</button>
      </form>,
    );

    const input = screen.getByLabelText("Valor contratual");
    await browserUser.type(input, "123456");

    expect(input).toHaveValue("R$ 1.234,56");
    expect(
      document.querySelector<HTMLInputElement>('input[name="valorContratual"]'),
    ).toHaveValue("1234.56");

    await browserUser.click(screen.getByRole("button", { name: "Salvar" }));
    expect(onSubmit.mock.results[0]?.value).toEqual({
      valorContratual: "1234.56",
    });
  });

  it("formata o decimal inicial e preserva o valor opcional vazio", () => {
    const { rerender } = render(
      <CurrencyInput
        label="Saldo estimado"
        name="saldoEstimado"
        defaultValue="125000.50"
      />,
    );

    expect(screen.getByLabelText("Saldo estimado")).toHaveValue(
      "R$ 125.000,50",
    );
    expect(
      document.querySelector<HTMLInputElement>('input[name="saldoEstimado"]'),
    ).toHaveValue("125000.50");

    rerender(
      <CurrencyInput
        key="empty"
        label="Saldo estimado"
        name="saldoEstimado"
        defaultValue=""
      />,
    );
    expect(screen.getByLabelText("Saldo estimado")).toHaveValue("");
    expect(
      document.querySelector<HTMLInputElement>('input[name="saldoEstimado"]'),
    ).toHaveValue("");
  });

  it("não aceita caracteres inválidos", () => {
    render(<CurrencyInput label="Valor da garantia" name="valorGarantia" />);

    const input = screen.getByLabelText("Valor da garantia");
    fireEvent.change(input, { target: { value: "valor inválido" } });

    expect(input).toHaveValue("");
    expect(
      document.querySelector<HTMLInputElement>('input[name="valorGarantia"]'),
    ).toHaveValue("");
  });
});
