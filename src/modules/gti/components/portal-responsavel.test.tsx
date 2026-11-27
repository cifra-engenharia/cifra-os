import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PortalResponsavel } from "./portal-responsavel";

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it("preserva o vínculo inativo e busca usuários somente ao abrir a seleção", async () => {
  vi.stubGlobal("ResizeObserver", ResizeObserverStub);
  const busca = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => [
      {
        id: "novo",
        email: "novo@example.test",
        funcionario: { nome: "Nova responsável" },
      },
    ],
  });
  vi.stubGlobal("fetch", busca);
  const usuario = userEvent.setup();
  const { container } = render(
    <PortalResponsavel
      nome="responsavelId"
      leitura={false}
      inicial={{
        id: "anterior",
        funcionario: null,
        status: "INATIVO",
        email: "anterior@example.test",
      }}
    />,
  );
  expect(screen.getByRole("status")).toHaveTextContent("inativo");
  expect(container.querySelector("input[type=hidden]")).toHaveValue("anterior");
  expect(busca).not.toHaveBeenCalled();
  await usuario.click(screen.getByRole("combobox", { name: "Responsável" }));
  await usuario.click(
    await screen.findByRole("option", { name: "Nova responsável" }),
  );
  expect(container.querySelector("input[type=hidden]")).toHaveValue("novo");
  expect(screen.getByText(/novo@example.test/)).toBeVisible();
  expect(screen.queryByRole("status")).toBeNull();
});

it("exibe e exige o e-mail apenas ao selecionar Não consta", async () => {
  vi.stubGlobal("ResizeObserver", ResizeObserverStub);
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({ ok: true, json: async () => [] }),
  );
  const usuario = userEvent.setup();
  render(
    <PortalResponsavel
      nome="responsavelId"
      leitura={false}
      emailInicial={null}
    />,
  );
  const escolha = screen.getByRole("combobox", { name: "Responsável" });
  expect(
    screen.queryByRole("textbox", { name: /e-mail do responsável/i }),
  ).toBeNull();

  await usuario.click(escolha);
  await usuario.click(screen.getByRole("option", { name: "Não consta" }));
  const email = screen.getByRole("textbox", { name: /e-mail do responsável/i });
  expect(email).toBeRequired();
  expect(email).toHaveAttribute("type", "email");
  await usuario.type(email, "contato@example.test");

  await usuario.click(escolha);
  await usuario.click(screen.getByRole("option", { name: "Sem responsável" }));
  expect(email).not.toBeInTheDocument();

  await usuario.click(escolha);
  await usuario.click(screen.getByRole("option", { name: "Não consta" }));
  expect(
    screen.getByRole("textbox", { name: /e-mail do responsável/i }),
  ).toHaveValue("contato@example.test");
});
