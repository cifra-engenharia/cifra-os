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
  it("reúne marca, controle da sidebar e ações globais na barra institucional", () => {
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
    const sidebarToggle = within(applicationBar).getByRole("button", {
      name: "Recolher sidebar",
    });
    expect(sidebarToggle).toHaveAttribute("aria-expanded", "true");
    expect(sidebarToggle).toHaveClass(
      "hover:bg-amber-50",
      "hover:text-amber-900",
      "active:bg-amber-100",
    );
    expect(
      within(applicationBar).getByRole("button", { name: "Abrir menu" }),
    ).toHaveClass(
      "hover:bg-amber-50",
      "hover:text-amber-900",
      "active:bg-amber-100",
    );
    expect(
      within(applicationBar).getByRole("searchbox", { name: "Busca em breve" }),
    ).toBeInTheDocument();
    expect(
      within(applicationBar).getByRole("button", {
        name: "Notificações, em breve",
      }),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("topbar-content")).not.toBeInTheDocument();
    expect(
      within(screen.getByTestId("desktop-sidebar")).queryByRole("link", {
        name: "CIFRA OS",
      }),
    ).not.toBeInTheDocument();
  });

  it("mantém os módulos recolhidos e abre as subopções sob demanda", async () => {
    const browserUser = userEvent.setup();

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
      const moduleButton = screen.getByRole("button", { name: moduleName });

      expect(moduleButton).toHaveAttribute("aria-expanded", "false");
      expect(moduleButton).toHaveClass(
        "hover:bg-amber-50",
        "hover:text-amber-900",
      );

      const disclosure = screen.getByTestId(
        `navigation-disclosure-${moduleName.toLowerCase()}`,
      );
      expect(disclosure).toHaveClass("ml-auto");
      expect(moduleButton.lastElementChild).toBe(disclosure);
    }

    expect(
      screen.queryByRole("link", { name: "Cargos" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Funcionários" }),
    ).not.toBeInTheDocument();

    await browserUser.click(screen.getByRole("button", { name: "RH/DP" }));

    expect(screen.getByRole("button", { name: "RH/DP" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    expect(screen.getByRole("link", { name: "Cargos" })).toHaveAttribute(
      "href",
      "/rh-dp/cargos",
    );
    expect(screen.getByRole("link", { name: "Funcionários" })).toHaveAttribute(
      "href",
      "/rh-dp/funcionarios",
    );
  });

  it("permite abrir vários módulos com rolagem invisível e rodapé fixo", async () => {
    const browserUser = userEvent.setup();

    render(
      <AuthenticatedLayout user={user} logoutAction={vi.fn()}>
        <p>Conteúdo privado</p>
      </AuthenticatedLayout>,
    );

    const sidebar = screen.getByTestId("desktop-sidebar");

    for (const moduleName of ["Licitações", "RH/DP", "Administração"]) {
      await browserUser.click(
        within(sidebar).getByRole("button", { name: moduleName }),
      );
      expect(
        within(sidebar).getByRole("button", { name: moduleName }),
      ).toHaveAttribute("aria-expanded", "true");
    }

    expect(within(sidebar).getByText("Contratos")).toBeInTheDocument();
    expect(
      within(sidebar).getByRole("link", { name: "Cargos" }),
    ).toBeInTheDocument();
    expect(within(sidebar).getByText("Permissões")).toBeInTheDocument();

    expect(
      within(sidebar).getByTestId("sidebar-navigation-scroll"),
    ).toHaveClass(
      "min-h-0",
      "flex-1",
      "overflow-y-auto",
      "[scrollbar-width:none]",
      "[&::-webkit-scrollbar]:hidden",
    );
    expect(within(sidebar).getByTestId("sidebar-fixed-footer")).toHaveClass(
      "z-30",
      "shrink-0",
      "bg-white",
    );
    expect(
      within(sidebar).getByTestId("sidebar-fixed-footer").className,
    ).not.toContain("shadow-");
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
    expect(within(header).queryByRole("heading")).not.toBeInTheDocument();
    expect(within(header).queryByText("Administrador")).not.toBeInTheDocument();
    expect(
      within(header).queryByText("a***@cifraengenharia.com.br"),
    ).not.toBeInTheDocument();
    expect(
      within(header).queryByLabelText("Perfil: Administrador"),
    ).not.toBeInTheDocument();
    expect(within(header).queryByText("AD")).not.toBeInTheDocument();
    expect(screen.getByTestId("application-bar-actions")).toHaveClass(
      "min-w-0",
      "flex-1",
      "justify-center",
    );
    expect(screen.getByTestId("authenticated-content-scroll")).toHaveClass(
      "overflow-y-auto",
    );
    expect(header).toHaveClass("h-12");
    expect(screen.getByRole("main")).not.toHaveClass("overflow-y-auto");
    expect(
      within(header).getByLabelText("Notificações, em breve"),
    ).toBeInTheDocument();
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
