import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AuthenticatedLayout } from "./authenticated-layout";

afterEach(() => {
  cleanup();
  document.body.style.overflow = "";
});

const user = {
  identificacao: "a***@cifraengenharia.com.br",
  tipoUsuario: "ADMIN" as const,
};

describe("AuthenticatedLayout", () => {
  it("mantém a marca e o controle da sidebar na barra institucional", () => {
    render(
      <AuthenticatedLayout user={user} logoutAction={vi.fn()}>
        <p>Conteúdo privado</p>
      </AuthenticatedLayout>,
    );

    const applicationBar = screen.getByTestId("application-bar");
    expect(applicationBar).toHaveClass("h-12");
    expect(
      within(applicationBar).getByRole("link", { name: "CIFRA OS" }),
    ).toBeInTheDocument();
    expect(applicationBar.querySelector("img")).toHaveAttribute(
      "src",
      expect.stringContaining("logo-cifra-transparent.png"),
    );
    expect(within(applicationBar).queryByText("CO")).not.toBeInTheDocument();
    expect(
      within(applicationBar).getByRole("button", {
        name: "Recolher sidebar",
      }),
    ).toHaveAttribute("aria-expanded", "true");
    expect(
      within(screen.getByTestId("desktop-sidebar")).queryByRole("link", {
        name: "CIFRA OS",
      }),
    ).not.toBeInTheDocument();
  });

  it("exibe a navegação autenticada e mantém somente o Dashboard ativo", () => {
    render(
      <AuthenticatedLayout user={user} logoutAction={vi.fn()}>
        <p>Conteúdo privado</p>
      </AuthenticatedLayout>,
    );

    expect(screen.getByText("Conteúdo privado")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Dashboard" })).toHaveAttribute(
      "aria-current",
      "page",
    );

    for (const moduleName of ["Licitações", "RH/DP", "Administração"]) {
      expect(
        screen.getByRole("button", { name: `${moduleName}, em breve` }),
      ).toHaveAttribute("aria-disabled", "true");
    }
  });

  it("exibe somente a identificação sanitizada do usuário", () => {
    render(
      <AuthenticatedLayout user={user} logoutAction={vi.fn()}>
        <p>Conteúdo privado</p>
      </AuthenticatedLayout>,
    );

    expect(
      screen.getAllByText("a***@cifraengenharia.com.br").length,
    ).toBeGreaterThan(0);
    expect(
      screen.queryByText("admin@cifraengenharia.com.br"),
    ).not.toBeInTheDocument();

    const header = screen.getByRole("banner");
    expect(within(header).queryByText("Administrador")).not.toBeInTheDocument();
    expect(
      within(header).queryByText("a***@cifraengenharia.com.br"),
    ).not.toBeInTheDocument();
    expect(
      within(header).getByLabelText("Perfil: Administrador"),
    ).toHaveTextContent("AD");
  });

  it("mantém os ícones e os acessos contextuais na sidebar compacta", async () => {
    const browserUser = userEvent.setup();

    render(
      <AuthenticatedLayout user={user} logoutAction={vi.fn()}>
        <p>Conteúdo privado</p>
      </AuthenticatedLayout>,
    );

    const collapseButton = screen.getByRole("button", {
      name: "Recolher sidebar",
    });
    expect(collapseButton).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByTestId("desktop-sidebar")).toHaveClass("w-72");

    await browserUser.click(collapseButton);

    const expandButton = screen.getByRole("button", {
      name: "Expandir sidebar",
    });
    expect(expandButton).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByTestId("desktop-sidebar")).toHaveClass("w-24");
    expect(
      screen.getByTestId("navigation-tooltip-dashboard"),
    ).toHaveTextContent("Dashboard");

    const licitacoesMenu = screen.getByTestId("navigation-flyout-licitações");
    expect(
      within(licitacoesMenu).getByRole("menuitem", {
        name: "Contratos, em breve",
      }),
    ).toBeDisabled();
    expect(
      within(licitacoesMenu).getByRole("menuitem", {
        name: "Clientes, em breve",
      }),
    ).toBeDisabled();
    expect(within(licitacoesMenu).queryByText("RH/DP")).not.toBeInTheDocument();
    expect(
      within(licitacoesMenu).queryByText("Administração"),
    ).not.toBeInTheDocument();

    await browserUser.click(expandButton);

    expect(
      screen.getByRole("button", { name: "Recolher sidebar" }),
    ).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByTestId("desktop-sidebar")).toHaveClass("w-72");
  });

  it("usa a action de logout recebida", async () => {
    const browserUser = userEvent.setup();
    const logoutAction = vi.fn().mockResolvedValue(undefined);

    render(
      <AuthenticatedLayout user={user} logoutAction={logoutAction}>
        <p>Conteúdo privado</p>
      </AuthenticatedLayout>,
    );

    await browserUser.click(screen.getByRole("button", { name: "Sair" }));

    await waitFor(() => expect(logoutAction).toHaveBeenCalledOnce());
  });

  it("abre e fecha a navegação móvel como drawer", async () => {
    const browserUser = userEvent.setup();

    render(
      <AuthenticatedLayout user={user} logoutAction={vi.fn()}>
        <p>Conteúdo privado</p>
      </AuthenticatedLayout>,
    );

    await browserUser.click(screen.getByRole("button", { name: "Abrir menu" }));

    expect(
      screen.getByRole("dialog", { name: "Navegação principal" }),
    ).toBeInTheDocument();

    const closeButtons = screen.getAllByRole("button", { name: "Fechar menu" });
    await browserUser.click(closeButtons.at(-1)!);

    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Navegação principal" }),
      ).not.toBeInTheDocument(),
    );
  });
});
