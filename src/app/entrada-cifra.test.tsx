import { fireEvent, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { EntradaCifra } from "./entrada-cifra";

let path = "/";
vi.mock("next/navigation", () => ({ usePathname: () => path }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("abre só na passagem do login para o início e permite pular", () => {
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  const open = vi.fn(function (this: HTMLDialogElement) {
    this.open = true;
  });
  const close = vi.fn(function (this: HTMLDialogElement) {
    this.open = false;
  });
  const view = render(<EntradaCifra />);
  Object.assign(view.container.querySelector("dialog")!, {
    showModal: open,
    close,
  });
  const navigate = (next: string) => {
    path = next;
    view.rerender(<EntradaCifra />);
  };
  for (const route of [
    "/login",
    "/trocar-senha-obrigatoria",
    "/",
    "/portais",
    "/",
    "/login",
  ])
    navigate(route);
  expect(open).not.toHaveBeenCalled();
  navigate("/");
  const dialog = view.getByRole("dialog");
  fireEvent.click(dialog);
  expect(dialog).not.toHaveAttribute("open");
  navigate("/login");
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  navigate("/");
  expect(open).toHaveBeenCalledTimes(1);
});
