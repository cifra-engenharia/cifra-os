import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";

import { MaskedInput } from "./masked-input";

afterEach(cleanup);

describe("MaskedInput", () => {
  it.each([
    ["CPF", "cpf", "12345678901", "123.456.789-01"],
    ["CEP", "cep", "50000000", "50000-000"],
    ["Telefone", "telefone", "8133334444", "(81) 3333-4444"],
    ["Celular", "celular", "81999998888", "(81) 99999-8888"],
  ] as const)(
    "aplica a máscara de %s durante a digitação",
    async (label, mask, digits, formatted) => {
      const browserUser = userEvent.setup();
      render(<MaskedInput label={label} name={mask} mask={mask} />);

      const input = screen.getByLabelText(label);
      await browserUser.type(input, digits);

      expect(input).toHaveValue(formatted);
    },
  );

  it("formata valores existentes e limita caracteres excedentes", async () => {
    const browserUser = userEvent.setup();
    render(
      <MaskedInput
        label="CPF"
        name="cpf"
        mask="cpf"
        defaultValue="12345678901"
      />,
    );

    const input = screen.getByLabelText("CPF");
    expect(input).toHaveValue("123.456.789-01");

    await browserUser.type(input, "999");
    expect(input).toHaveValue("123.456.789-01");
  });
});
