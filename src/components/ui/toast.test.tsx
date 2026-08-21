import { act, cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { toast, Toaster } from "./toast";

afterEach(() => {
  act(() => toast.dismiss());
  cleanup();
});

describe("toast compartilhado", () => {
  it("apresenta success, error e warning sem ação de desfazer", async () => {
    render(<Toaster />);

    act(() => {
      toast.success("Cliente criado com sucesso.");
      toast.error("Não foi possível salvar o cliente.");
      toast.warning("Revise os dados informados.");
    });

    await screen.findAllByText("Sucesso");
    const successToast = document.querySelector(
      '[data-slot="toast"][data-type="success"]',
    );
    const errorToast = document.querySelector(
      '[data-slot="toast"][data-type="error"]',
    );
    const warningToast = document.querySelector(
      '[data-slot="toast"][data-type="warning"]',
    );

    expect(successToast).toHaveAttribute("data-type", "success");
    expect(errorToast).toHaveAttribute("data-type", "error");
    expect(warningToast).toHaveAttribute("data-type", "warning");
    expect(
      within(successToast as HTMLElement).getByText(
        "Cliente criado com sucesso.",
      ),
    ).toBeVisible();
    expect(
      within(errorToast as HTMLElement).getByText(
        "Não foi possível salvar o cliente.",
      ),
    ).toBeVisible();
    expect(
      within(warningToast as HTMLElement).getByText(
        "Revise os dados informados.",
      ),
    ).toBeVisible();
    expect(screen.queryByRole("button", { name: /undo|desfazer/i })).toBeNull();
    expect(
      document.querySelectorAll('[aria-label="Fechar notificação"]'),
    ).toHaveLength(3);
  });
});
