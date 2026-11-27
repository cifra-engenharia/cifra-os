import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PortalResponsavel } from "./portal-responsavel";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it("preserva o vínculo inativo e busca usuários somente ao abrir a seleção", async () => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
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
