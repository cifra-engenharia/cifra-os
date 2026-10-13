import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ContratoForm } from "./contrato-form";
import { useActionState } from "react";
import type { ContratoActionState } from "../contratos.action-state";

afterEach(cleanup);
const references = { estados: [], clientes: [], gestores: [], diretores: [] };
const props = {
  mode: "edit" as const,
  title: "Contrato",
  description: "Editar",
  backHref: "/licitacoes/contratos",
  references,
};
const guarantees = ["Seguro", "Caução", "Fiança"].map((tpGarantia, index) => ({
  id: `id-${index}`,
  tpGarantia,
  valorGarantia: `${index + 1}.00`,
  vigGarantia: "2026-12-31",
}));

describe("grupos de garantias", () => {
  it("preserva os campos após falha usando o useActionState real", async () => {
    const user = userEvent.setup();
    const saved = vi.fn();
    function Harness() {
      const [state, action, pending] = useActionState<
        ContratoActionState,
        FormData
      >(
        async (_previous, data) => {
          saved(JSON.parse(String(data.get("garantias"))));
          await Promise.resolve();
          return {
            status: "ERRO",
            mensagem: "Garantia 1: revise os dados.",
            garantiaIndex: 0,
          };
        },
        { status: "INICIAL" },
      );
      return (
        <ContratoForm
          {...props}
          action={action}
          actionState={state}
          isPending={pending}
        />
      );
    }
    render(<Harness />);
    await user.type(
      screen.getByRole("textbox", { name: "Código" }),
      "ct-falha",
    );
    await user.type(
      screen.getByRole("textbox", { name: "Tipo de garantia" }),
      "Seguro",
    );
    await user.type(
      screen.getByRole("textbox", { name: "Observações" }),
      "Preservar",
    );
    await user.click(screen.getByRole("button", { name: "Salvar alterações" }));
    await screen.findByRole("alert");
    expect(saved).toHaveBeenCalledWith([
      { tpGarantia: "Seguro", valorGarantia: "", vigGarantia: "" },
    ]);
    expect(screen.getByRole("textbox", { name: "Código" })).toHaveValue(
      "ct-falha",
    );
    expect(screen.getByRole("textbox", { name: "Observações" })).toHaveValue(
      "Preservar",
    );
    expect(
      screen.getByRole("textbox", { name: "Tipo de garantia" }),
    ).toHaveValue("Seguro");
  });
  it("mantém dados e ordem ao remover item intermediário, desfazer e salvar", async () => {
    const user = userEvent.setup();
    const action = vi.fn();
    render(
      <ContratoForm
        {...props}
        initialValues={{ garantias: guarantees }}
        action={action}
      />,
    );
    await user.type(
      within(screen.getByRole("group", { name: "Garantia 3" })).getByRole(
        "textbox",
        { name: "Tipo de garantia" },
      ),
      " nova",
    );
    await user.click(
      screen.getByRole("button", { name: "Remover garantia 2" }),
    );
    expect(
      screen.getAllByRole("group", { name: /^Garantia \d+$/ }),
    ).toHaveLength(2);
    expect(
      within(screen.getByRole("group", { name: "Garantia 2" })).getByRole(
        "textbox",
        { name: "Tipo de garantia" },
      ),
    ).toHaveValue("Fiança nova");
    expect(
      screen.getByRole("button", { name: "Adicionar garantia" }),
    ).toHaveFocus();
    await user.click(screen.getByRole("button", { name: "Desfazer" }));
    expect(
      within(screen.getByRole("group", { name: "Garantia 2" })).getByRole(
        "textbox",
        { name: "Tipo de garantia" },
      ),
    ).toHaveFocus();
    await user.click(screen.getByRole("button", { name: "Salvar alterações" }));
    await waitFor(() => expect(action).toHaveBeenCalledOnce());
    expect(JSON.parse(action.mock.calls[0][0].get("garantias"))).toEqual([
      guarantees[0],
      guarantees[1],
      { ...guarantees[2], tpGarantia: "Fiança nova" },
    ]);
  });
  it("preserva entradas quando a action retorna erro e contextualiza com foco", async () => {
    const user = userEvent.setup();
    const action = vi.fn();
    const { rerender } = render(<ContratoForm {...props} action={action} />);
    await user.type(screen.getByRole("textbox", { name: "Código" }), "ct-123");
    await user.type(
      screen.getByRole("textbox", { name: "Tipo de garantia" }),
      "Seguro",
    );
    await user.type(
      screen.getByRole("textbox", { name: "Valor da garantia" }),
      "1234",
    );
    await user.click(screen.getByRole("button", { name: "Salvar alterações" }));
    await waitFor(() => expect(action).toHaveBeenCalledOnce());
    rerender(
      <ContratoForm
        {...props}
        action={action}
        actionState={{
          status: "ERRO",
          mensagem: "Garantia 1: revise o tipo.",
          garantiaIndex: 0,
        }}
      />,
    );
    expect(screen.getByRole("textbox", { name: "Código" })).toHaveValue(
      "ct-123",
    );
    expect(
      screen.getByRole("textbox", { name: "Tipo de garantia" }),
    ).toHaveValue("Seguro");
    expect(
      screen.getByRole("textbox", { name: "Valor da garantia" }),
    ).toHaveValue("R$ 12,34");
    expect(screen.getByRole("alert")).toHaveTextContent("Garantia 1");
    expect(screen.getByRole("group", { name: "Garantia 1" })).toHaveFocus();
  });
  it("envia lista vazia ao remover todos e adiciona com foco por teclado", async () => {
    const user = userEvent.setup();
    const action = vi.fn();
    render(<ContratoForm {...props} action={action} />);
    await user.click(
      screen.getByRole("button", { name: "Remover garantia 1" }),
    );
    await user.click(screen.getByRole("button", { name: "Salvar alterações" }));
    await waitFor(() => expect(action).toHaveBeenCalledOnce());
    expect(action.mock.calls[0][0].get("garantias")).toBe("[]");
    screen.getByRole("button", { name: "Adicionar garantia" }).focus();
    await user.keyboard("{Enter}");
    expect(
      screen.getByRole("textbox", { name: "Tipo de garantia" }),
    ).toHaveFocus();
  });
  it("com apenas editar preserva valores omitidos e bloqueia remover garantia salva", async () => {
    const user = userEvent.setup();
    const action = vi.fn();
    render(
      <ContratoForm
        {...props}
        action={action}
        initialValues={{ garantias: [guarantees[0]] }}
        canViewValues={false}
        canEditValues={false}
      />,
    );
    expect(
      screen.getByRole("button", { name: "Remover garantia 1" }),
    ).toBeDisabled();
    expect(
      screen.queryByRole("textbox", { name: "Valor da garantia" }),
    ).not.toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: "Adicionar garantia" }),
    );
    await user.type(
      within(screen.getByRole("group", { name: "Garantia 2" })).getByRole(
        "textbox",
        { name: "Tipo de garantia" },
      ),
      "Novo",
    );
    await user.click(screen.getByRole("button", { name: "Salvar alterações" }));
    await waitFor(() => expect(action).toHaveBeenCalledOnce());
    const items = JSON.parse(action.mock.calls[0][0].get("garantias"));
    expect(items).toHaveLength(2);
    expect(
      items.every((item: object) => !Object.hasOwn(item, "valorGarantia")),
    ).toBe(true);
  });
});
