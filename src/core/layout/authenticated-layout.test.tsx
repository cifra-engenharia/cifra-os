import {
  cleanup,
  fireEvent,
  render as renderBase,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type { ReactElement } from "react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ThemeProvider } from "@/core/theme/theme-provider";

import { AuthenticatedLayout } from "./authenticated-layout";

const navigationMocks = vi.hoisted(() => ({
  pathname: "/",
  push: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => navigationMocks.pathname,
  useRouter: () => ({
    push: navigationMocks.push,
    refresh: navigationMocks.refresh,
  }),
}));

vi.mock("@/modules/admin/notificacoes/components/notificacao-bell", () => ({
  NotificacaoBell: () => (
    <a href="/notificacoes" aria-label="Notificações">
      Notificações
    </a>
  ),
}));

vi.mock("@/modules/mapa-usuarios/components/presenca-tracker", () => ({
  PresencaProvider: ({ children }: { children: React.ReactNode }) => children,
}));

function render(ui: ReactElement) {
  const result = renderBase(<ThemeProvider>{ui}</ThemeProvider>);

  return {
    ...result,
    rerender: (nextUi: ReactElement) =>
      result.rerender(<ThemeProvider>{nextUi}</ThemeProvider>),
  };
}

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  document.body.style.overflow = "";
  document.documentElement.classList.remove("dark");
  document.documentElement.style.colorScheme = "";
  window.localStorage.clear();
  navigationMocks.pathname = "/";
  navigationMocks.push.mockClear();
});

const user = {
  identificacao: "a***@cifraengenharia.com.br",
  tipoUsuario: "ADMIN" as const,
};

const licitacoesPermissions = [
  "licitacoes.clientes.visualizar",
  "licitacoes.contratos.visualizar",
  "auditoria.visualizar_licitacoes",
];

describe("AuthenticatedLayout", () => {
  it("leva a marca ao início e exibe Início, Calendário e Portais também no menu móvel", async () => {
    navigationMocks.pathname = "/portais/pernambuco/operacional";
    const browserUser = userEvent.setup();
    render(
      <AuthenticatedLayout
        user={{ ...user, tipoUsuario: "REGULAR", somentePortais: true }}
        logoutAction={vi.fn()}
      >
        <p>Operacional</p>
      </AuthenticatedLayout>,
    );
    const desktop = within(screen.getByTestId("desktop-sidebar"));
    const nav = within(
      desktop.getByRole("navigation", { name: "Navegação principal" }),
    );
    expect(nav.getAllByRole("link")).toEqual([
      nav.getByRole("link", { name: "Início" }),
      nav.getByRole("link", { name: "Calendário" }),
      nav.getByRole("link", { name: "Portais" }),
      nav.getByRole("link", { name: "Endereços" }),
    ]);
    expect(nav.getByRole("link", { name: "Início" })).not.toHaveAttribute(
      "aria-current",
    );
    expect(nav.getByRole("link", { name: "Portais" })).toHaveAttribute(
      "aria-current",
      "location",
    );
    expect(screen.getByRole("link", { name: "CIFRA OS" })).toHaveAttribute(
      "href",
      "/",
    );
    await browserUser.click(screen.getByRole("button", { name: "Abrir menu" }));
    const mobile = within(
      await screen.findByRole("dialog", { name: "Navegação principal" }),
    );
    expect(mobile.getAllByRole("link")).toEqual([
      mobile.getByRole("link", { name: "Início" }),
      mobile.getByRole("link", { name: "Calendário" }),
      mobile.getByRole("link", { name: "Portais" }),
      mobile.getByRole("link", { name: "Endereços" }),
    ]);
  });

  it("mantém o GTI ativo com apenas a permissão de atribuição", () => {
    navigationMocks.pathname = "/gti/usuarios/selecionado/perfis";
    render(
      <AuthenticatedLayout
        user={{ ...user, tipoUsuario: "REGULAR" }}
        permissions={["admin.usuarios.gerenciar_perfis"]}
        logoutAction={vi.fn()}
      >
        <p>Atribuições</p>
      </AuthenticatedLayout>,
    );
    const sidebar = within(screen.getByTestId("desktop-sidebar"));
    expect(sidebar.getByRole("button", { name: "GTI" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    expect(
      sidebar.getByRole("link", { name: "Usuários" }),
    ).toHaveAttribute("href", "/gti/usuarios");
    expect(
      sidebar.queryByRole("link", { name: "Gestão de portais" }),
    ).toBeNull();
    expect(sidebar.queryByRole("button", { name: "Administração" })).toBeNull();
  });
  it.each([
    {
      permissions: ["*"],
      destinations: ["/gti/portais", "/gti/enderecos", "/gti/perfis-permissoes", "/gti/usuarios"],
    },
    {
      permissions: [
        "admin.perfis.visualizar",
        "admin.usuarios.gerenciar_perfis",
      ],
      destinations: ["/gti/perfis-permissoes", "/gti/usuarios"],
    },
    {
      permissions: ["portais.acessos.gerenciar"],
      destinations: ["/gti/portais", "/gti/perfis-permissoes/portais"],
    },
    {
      permissions: ["portais.administracao.visualizar"],
      destinations: ["/gti/portais"],
    },
    {
      permissions: ["admin.perfis.visualizar"],
      destinations: ["/gti/perfis-permissoes"],
    },
  ])(
    "exibe só os destinos disponíveis para $permissions",
    ({ permissions, destinations }) => {
      navigationMocks.pathname = destinations[0];
      render(
        <AuthenticatedLayout
          user={{ ...user, tipoUsuario: "REGULAR" }}
          permissions={permissions}
          logoutAction={vi.fn()}
        >
          <p>GTI</p>
        </AuthenticatedLayout>,
      );
      const submenu = within(screen.getByTestId("navigation-submenu-gti"));
      const links = submenu.getAllByRole("link");
      expect(links.map((link) => link.getAttribute("href"))).toEqual(
        destinations,
      );
      expect(links[0]).toHaveAttribute("aria-current", "page");
      expect(submenu.queryByRole("link", { name: "Painel do GTI" })).toBeNull();
    },
  );
  it("oferece recuperação sem dashboard ou visualização de usuários somente ao regular autorizado", async () => {
    const browserUser = userEvent.setup();
    const view = render(
      <AuthenticatedLayout
        user={{ ...user, tipoUsuario: "REGULAR" }}
        permissions={["admin.usuarios.redefinir_senha_admin"]}
        logoutAction={vi.fn()}
      >
        <p>Recuperação</p>
      </AuthenticatedLayout>,
    );
    const sidebar = screen.getByTestId("desktop-sidebar");
    await browserUser.click(
      within(sidebar).getByRole("button", { name: "Administração" }),
    );
    expect(
      within(sidebar).getByRole("link", { name: "Recuperar Admin" }),
    ).toHaveAttribute("href", "/administracao/recuperar-admin");
    expect(
      within(sidebar).queryByRole("link", { name: "Usuários" }),
    ).not.toBeInTheDocument();
    expect(
      within(sidebar).queryByRole("link", { name: "Dashboard" }),
    ).not.toBeInTheDocument();
    view.rerender(
      <AuthenticatedLayout
        user={user}
        permissions={["*"]}
        logoutAction={vi.fn()}
      >
        <p>Admin</p>
      </AuthenticatedLayout>,
    );
    expect(
      within(sidebar).queryByRole("link", { name: "Recuperar Admin" }),
    ).not.toBeInTheDocument();
  });
  it.each([
    {
      permissions: ["rh.funcionarios.visualizar"],
      visible: "Funcionários",
      hidden: "Cargos",
    },
    {
      permissions: ["rh.cargos.visualizar"],
      visible: "Cargos",
      hidden: "Funcionários",
    },
  ])(
    "filtra os destinos de RH e preserva acesso combinado: $visible",
    async ({ permissions, visible, hidden }) => {
      const browserUser = userEvent.setup();
      render(
        <AuthenticatedLayout
          user={{ ...user, tipoUsuario: "REGULAR" }}
          permissions={[...licitacoesPermissions, ...permissions]}
          logoutAction={vi.fn()}
        >
          <p>Conteúdo privado</p>
        </AuthenticatedLayout>,
      );
      expect(
        screen.getByRole("button", { name: "Licitações" }),
      ).toBeInTheDocument();
      await browserUser.click(screen.getByRole("button", { name: "RH/DP" }));
      expect(screen.getByRole("link", { name: visible })).toBeInTheDocument();
      expect(
        screen.queryByRole("link", { name: hidden }),
      ).not.toBeInTheDocument();
    },
  );

  it.each(licitacoesPermissions)(
    "oculta RH no desktop e mobile para acesso somente a %s",
    async (permission) => {
      const browserUser = userEvent.setup();
      render(
        <AuthenticatedLayout
          user={{ ...user, tipoUsuario: "REGULAR" }}
          permissions={[permission]}
          logoutAction={vi.fn()}
        >
          <p>Conteúdo privado</p>
        </AuthenticatedLayout>,
      );
      expect(
        screen.queryByRole("button", { name: "RH/DP" }),
      ).not.toBeInTheDocument();
      await browserUser.click(
        screen.getByRole("button", { name: "Recolher sidebar" }),
      );
      expect(
        screen.queryByRole("button", { name: "RH/DP" }),
      ).not.toBeInTheDocument();
      await browserUser.click(
        screen.getByRole("button", { name: "Abrir menu" }),
      );
      const mobile = screen.getByRole("dialog", {
        name: "Navegação principal",
      });
      expect(
        within(mobile).queryByRole("button", { name: "RH/DP" }),
      ).not.toBeInTheDocument();
      expect(
        within(mobile).getByRole("button", { name: "Licitações" }),
      ).toBeInTheDocument();
    },
  );

  it("exibe somente os destinos de Licitações autorizados", async () => {
    const browserUser = userEvent.setup();

    render(
      <AuthenticatedLayout
        user={user}
        permissions={["licitacoes.contratos.visualizar"]}
        logoutAction={vi.fn()}
      >
        <p>Conteúdo privado</p>
      </AuthenticatedLayout>,
    );

    await browserUser.click(screen.getByRole("button", { name: "Licitações" }));

    expect(screen.getByRole("link", { name: "Contratos" })).toHaveAttribute(
      "href",
      "/licitacoes/contratos",
    );
    expect(
      screen.queryByRole("link", { name: "Clientes" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Auditoria" }),
    ).not.toBeInTheDocument();
  });

  it("mantém Auditoria acessível isoladamente e oculta o módulo sem permissões", async () => {
    const browserUser = userEvent.setup();
    const { rerender } = render(
      <AuthenticatedLayout
        user={user}
        permissions={["auditoria.visualizar_licitacoes"]}
        logoutAction={vi.fn()}
      >
        <p>Conteúdo privado</p>
      </AuthenticatedLayout>,
    );

    await browserUser.click(screen.getByRole("button", { name: "Licitações" }));
    expect(screen.getByRole("link", { name: "Auditoria" })).toHaveAttribute(
      "href",
      "/licitacoes/auditoria",
    );
    expect(
      screen.queryByRole("link", { name: "Contratos" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Clientes" }),
    ).not.toBeInTheDocument();

    rerender(
      <AuthenticatedLayout user={user} permissions={[]} logoutAction={vi.fn()}>
        <p>Conteúdo privado</p>
      </AuthenticatedLayout>,
    );

    expect(
      screen.queryByRole("button", { name: "Licitações" }),
    ).not.toBeInTheDocument();
  });

  it("reúne marca, controle da sidebar e ações globais na barra institucional", () => {
    render(
      <AuthenticatedLayout user={user} logoutAction={vi.fn()}>
        <p>Conteúdo privado</p>
      </AuthenticatedLayout>,
    );

    const applicationBar = screen.getByTestId("application-bar");
    expect(applicationBar).toHaveClass("h-12");
    expect(screen.getByTestId("application-bar-navigation")).toHaveClass(
      "lg:pl-7",
    );
    expect(
      within(screen.getByTestId("application-bar-navigation")).getByRole(
        "link",
        {
          name: "CIFRA OS",
        },
      ),
    ).toHaveAttribute("href", "/");
    expect(screen.getByTestId("application-bar-actions")).toHaveClass(
      "justify-end",
      "pr-3",
    );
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
      "hover:bg-accent-soft",
      "hover:text-accent-foreground",
      "active:bg-accent-soft",
    );
    expect(
      within(applicationBar).getByRole("button", { name: "Abrir menu" }),
    ).toHaveClass(
      "hover:bg-accent-soft",
      "hover:text-accent-foreground",
      "active:bg-accent-soft",
    );
    expect(
      within(applicationBar).getByRole("button", { name: "Buscar no sistema" }),
    ).toBeEnabled();
    expect(
      within(applicationBar).getByRole("link", {
        name: "Notificações",
      }),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("topbar-content")).not.toBeInTheDocument();
    expect(
      within(screen.getByTestId("desktop-sidebar")).queryByRole("link", {
        name: "CIFRA OS",
      }),
    ).not.toBeInTheDocument();
  });

  it.each(["Control", "Meta"])(
    "abre a busca global com %s+K e restaura o foco ao fechar",
    async (modifier) => {
      vi.stubGlobal("ResizeObserver", ResizeObserverStub);
      const browserUser = userEvent.setup();
      render(
        <AuthenticatedLayout user={user} logoutAction={vi.fn()}>
          <p>Conteúdo privado</p>
        </AuthenticatedLayout>,
      );
      const trigger = screen.getByRole("button", { name: "Buscar no sistema" });

      await browserUser.keyboard(`{${modifier}>}k{/${modifier}}`);

      const dialog = await screen.findByRole("dialog", {
        name: "Buscar no sistema",
      });
      await waitFor(() =>
        expect(within(dialog).getByRole("combobox")).toHaveFocus(),
      );

      await browserUser.keyboard("{Escape}");

      await waitFor(() => expect(trigger).toHaveFocus());
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    },
  );

  it("oferece na busca somente o Dashboard da Administração", async () => {
    vi.stubGlobal("ResizeObserver", ResizeObserverStub);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ portais: [], contratos: [] })),
    );
    const browserUser = userEvent.setup();
    render(
      <AuthenticatedLayout
        user={user}
        permissions={["*"]}
        logoutAction={vi.fn()}
      >
        <p>Conteúdo privado</p>
      </AuthenticatedLayout>,
    );

    await browserUser.click(
      screen.getByRole("button", { name: "Buscar no sistema" }),
    );
    fireEvent.change(screen.getByRole("combobox"), {
      target: { value: "Dashboard" },
    });

    const result = screen.getByRole("option", {
      name: /^Dashboard\s*Administração$/i,
    });
    expect(screen.getAllByRole("option", { name: /dashboard/i })).toEqual([
      result,
    ]);
    await browserUser.click(result);
    expect(navigationMocks.push).toHaveBeenCalledWith("/administracao");
  });

  it("mantém os módulos recolhidos e abre as subopções sob demanda", async () => {
    navigationMocks.pathname = "/portais";
    const browserUser = userEvent.setup();

    render(
      <AuthenticatedLayout
        user={user}
        permissions={["*"]}
        logoutAction={vi.fn()}
      >
        <p>Conteúdo privado</p>
      </AuthenticatedLayout>,
    );

    expect(screen.getByText("Conteúdo privado")).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Dashboard" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Portais" })).toHaveAttribute(
      "aria-current",
      "page",
    );

    for (const moduleName of ["RH/DP"]) {
      const moduleButton = screen.getByRole("button", { name: moduleName });

      expect(moduleButton).toHaveAttribute("aria-expanded", "false");
      expect(moduleButton).toHaveClass(
        "hover:bg-accent-soft",
        "hover:text-accent-foreground",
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
    const submenu = screen.getByTestId("navigation-submenu-rh/dp");
    expect(submenu.closest("[inert]")).not.toBeNull();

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
    expect(submenu.closest("[inert]")).toBeNull();

    await browserUser.click(screen.getByRole("button", { name: "RH/DP" }));
    expect(submenu.closest("[inert]")).not.toBeNull();
    expect(screen.queryByRole("link", { name: "Cargos" })).toBeNull();

    const administrationButton = screen.getByRole("button", {
      name: "Administração",
    });

    expect(administrationButton).toHaveAttribute("aria-expanded", "false");

    await browserUser.click(administrationButton);

    expect(administrationButton).toHaveAttribute("aria-expanded", "true");
    expect(
      within(screen.getByTestId("navigation-submenu-administração")).getByRole(
        "link",
        { name: "Dashboard" },
      ),
    ).toHaveAttribute("href", "/administracao");
    expect(screen.queryByRole("link", { name: "Usuários" })).toBeNull();

    await browserUser.click(screen.getByRole("button", { name: "GTI" }));
    expect(screen.getByRole("link", { name: "Usuários" })).toHaveAttribute(
      "href",
      "/gti/usuarios",
    );
    expect(screen.queryByRole("link", { name: "Atribuir perfis" })).toBeNull();
  });

  it("usa linha animada no hover dos subitens sem fundo persistente", async () => {
    const browserUser = userEvent.setup();
    render(
      <AuthenticatedLayout
        user={user}
        permissions={["*"]}
        logoutAction={vi.fn()}
      >
        <p>Conteúdo privado</p>
      </AuthenticatedLayout>,
    );

    await browserUser.click(screen.getByRole("button", { name: "RH/DP" }));
    const funcionariosLink = screen.getByRole("link", {
      name: "Funcionários",
    });
    const funcionariosLabel = funcionariosLink.querySelector("span.relative");

    expect(funcionariosLink).not.toHaveClass("hover:bg-accent-soft");
    expect(funcionariosLink).toHaveClass(
      "group/subitem",
      "hover:text-accent-foreground",
    );
    expect(funcionariosLabel).toHaveClass(
      "after:origin-left",
      "after:h-0.5",
      "after:bg-accent-border",
      "after:scale-x-0",
      "group-hover/subitem:after:scale-x-100",
      "after:duration-200",
      "motion-reduce:after:transition-none",
    );

    await browserUser.click(
      screen.getByRole("button", { name: "Recolher sidebar" }),
    );
    await browserUser.click(screen.getByRole("button", { name: "RH/DP" }));
    const compactMenu = screen.getByTestId("navigation-flyout-rh/dp");
    const compactLink = within(compactMenu).getByRole("menuitem", {
      name: "Funcionários",
    });

    expect(compactLink).not.toHaveClass("hover:bg-accent-soft");
    expect(compactLink.querySelector("span.relative")).toHaveClass(
      "group-hover/subitem:after:scale-x-100",
    );

    await browserUser.click(screen.getByRole("button", { name: "Abrir menu" }));
    const mobileMenu = screen.getByRole("dialog", {
      name: "Navegação principal",
    });
    await browserUser.click(
      within(mobileMenu).getByRole("button", { name: "RH/DP" }),
    );
    const mobileLink = within(mobileMenu).getByRole("link", {
      name: "Funcionários",
    });

    expect(mobileLink).not.toHaveClass("hover:bg-accent-soft");
    expect(mobileLink.querySelector("span.relative")).toHaveClass(
      "group-hover/subitem:after:scale-x-100",
    );
  });

  it("marca a rota ativa com fundo suave e bolinha antes do texto", async () => {
    navigationMocks.pathname = "/rh-dp/funcionarios";
    const browserUser = userEvent.setup();
    render(
      <AuthenticatedLayout
        user={user}
        permissions={["rh.funcionarios.visualizar", "rh.cargos.visualizar"]}
        logoutAction={vi.fn()}
      >
        <p>Conteúdo privado</p>
      </AuthenticatedLayout>,
    );

    const funcionariosLink = screen.getByRole("link", {
      name: "Funcionários",
    });
    const cargosLink = screen.getByRole("link", { name: "Cargos" });
    const activeIndicator = funcionariosLink.querySelector(
      "[data-active-route-indicator]",
    );

    expect(funcionariosLink).toHaveAttribute("aria-current", "page");
    expect(funcionariosLink).toHaveClass("bg-accent-soft");
    expect(funcionariosLink).toHaveClass("font-semibold", "text-foreground");
    expect(activeIndicator).toHaveClass("size-2", "rounded-full", "bg-accent");
    expect(funcionariosLink.firstElementChild).toBe(activeIndicator);
    expect(activeIndicator).toHaveAttribute("aria-hidden", "true");
    expect(cargosLink.firstElementChild).toHaveClass("size-2", "shrink-0");
    expect(screen.getByTestId("navigation-submenu-rh/dp")).not.toHaveClass(
      "border-l",
    );
    expect(cargosLink).not.toHaveAttribute("aria-current");
    expect(
      cargosLink.querySelector("[data-active-route-indicator]"),
    ).not.toBeInTheDocument();

    await browserUser.click(
      screen.getByRole("button", { name: "Recolher sidebar" }),
    );
    await browserUser.click(screen.getByRole("button", { name: "RH/DP" }));
    const compactMenu = screen.getByTestId("navigation-flyout-rh/dp");
    const compactLink = within(compactMenu).getByRole("menuitem", {
      name: "Funcionários",
    });

    expect(compactLink).toHaveAttribute("aria-current", "page");
    expect(
      compactLink.querySelector("[data-active-route-indicator]"),
    ).toHaveClass("size-2", "bg-accent");
    expect(compactLink).toHaveClass("bg-accent-soft", "rounded-lg");
  });

  it("mantém a faixa no módulo da rota ao recolher e abrir outro grupo", async () => {
    navigationMocks.pathname = "/rh-dp/funcionarios";
    const browserUser = userEvent.setup();
    render(
      <AuthenticatedLayout
        user={user}
        permissions={["*"]}
        logoutAction={vi.fn()}
      >
        <p>Conteúdo privado</p>
      </AuthenticatedLayout>,
    );
    const moduleButton = screen.getByRole("button", { name: "RH/DP" });
    const indicator = () =>
      moduleButton.parentElement?.querySelector(
        "[data-active-module-indicator]",
      );
    expect(indicator()).toHaveClass("w-1.5", "bg-accent");
    expect(moduleButton).not.toHaveClass("bg-accent-soft");
    await browserUser.click(moduleButton);
    await browserUser.click(
      screen.getByRole("button", { name: "Administração" }),
    );
    expect(indicator()).toBeInTheDocument();
    expect(
      screen
        .getByRole("button", { name: "Administração" })
        .parentElement?.querySelector("[data-active-module-indicator]"),
    ).toBeNull();
    await browserUser.click(
      screen.getByRole("button", { name: "Recolher sidebar" }),
    );
    expect(indicator()).toBeInTheDocument();
    await browserUser.click(screen.getByRole("button", { name: "Abrir menu" }));
    const mobileMenu = screen.getByRole("dialog", {
      name: "Navegação principal",
    });
    const mobileLink = within(mobileMenu).getByRole("link", {
      name: "Funcionários",
    });
    expect(mobileLink).toHaveClass("bg-accent-soft");
    expect(mobileLink.firstElementChild).toHaveAttribute(
      "data-active-route-indicator",
    );
  });

  it("identifica Portais com faixa lateral sem fundo persistente", () => {
    navigationMocks.pathname = "/portais";
    render(
      <AuthenticatedLayout user={user} logoutAction={vi.fn()}>
        <p>Conteúdo privado</p>
      </AuthenticatedLayout>,
    );
    const link = screen.getByRole("link", { name: "Portais" });
    expect(link).toHaveAttribute("aria-current", "page");
    expect(link).not.toHaveClass("bg-accent-soft");
    expect(
      link.parentElement?.querySelector("[data-active-module-indicator]"),
    ).toHaveAttribute("aria-hidden", "true");
  });

  it("abre o submenu compacto por clique alinhado ao item e controla seu fechamento", async () => {
    const browserUser = userEvent.setup();
    render(
      <AuthenticatedLayout
        user={user}
        permissions={["rh.funcionarios.visualizar", "rh.cargos.visualizar"]}
        logoutAction={vi.fn()}
      >
        <p>Conteúdo privado</p>
      </AuthenticatedLayout>,
    );

    await browserUser.click(
      screen.getByRole("button", { name: "Recolher sidebar" }),
    );
    const rhButton = screen.getByRole("button", { name: "RH/DP" });
    vi.spyOn(rhButton, "getBoundingClientRect").mockReturnValue({
      top: 120,
      right: 96,
      bottom: 164,
      left: 52,
      width: 44,
      height: 44,
      x: 52,
      y: 120,
      toJSON: () => ({}),
    });

    expect(rhButton).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.queryByTestId("navigation-flyout-rh/dp"),
    ).not.toBeInTheDocument();

    await browserUser.click(rhButton);

    const flyout = screen.getByTestId("navigation-flyout-rh/dp");
    expect(rhButton).toHaveAttribute("aria-expanded", "true");
    expect(flyout).toHaveStyle({ top: "120px", left: "108px" });
    expect(flyout.parentElement).toBe(document.body);
    expect(
      within(flyout).getByRole("menuitem", { name: "Cargos" }),
    ).toHaveAttribute("href", "/rh-dp/cargos");

    await browserUser.keyboard("{Escape}");
    expect(
      screen.queryByTestId("navigation-flyout-rh/dp"),
    ).not.toBeInTheDocument();
    expect(rhButton).toHaveFocus();

    await browserUser.click(rhButton);
    await browserUser.click(screen.getByText("Conteúdo privado"));
    expect(
      screen.queryByTestId("navigation-flyout-rh/dp"),
    ).not.toBeInTheDocument();

    await browserUser.click(rhButton);
    await browserUser.click(rhButton);
    expect(rhButton).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.queryByTestId("navigation-flyout-rh/dp"),
    ).not.toBeInTheDocument();
  });

  it("permite abrir vários módulos com rolagem invisível e rodapé fixo", async () => {
    const browserUser = userEvent.setup();

    render(
      <AuthenticatedLayout
        user={user}
        permissions={[
          "rh.funcionarios.visualizar",
          "rh.cargos.visualizar",
          "admin.dashboard.visualizar",
          "admin.usuarios.visualizar",
          "admin.perfis.visualizar",
        ]}
        logoutAction={vi.fn()}
      >
        <p>Conteúdo privado</p>
      </AuthenticatedLayout>,
    );

    const sidebar = screen.getByTestId("desktop-sidebar");

    for (const moduleName of ["RH/DP"]) {
      await browserUser.click(
        within(sidebar).getByRole("button", { name: moduleName }),
      );
      expect(
        within(sidebar).getByRole("button", { name: moduleName }),
      ).toHaveAttribute("aria-expanded", "true");
    }

    expect(
      within(sidebar).queryByRole("button", { name: "Licitações" }),
    ).not.toBeInTheDocument();
    expect(
      within(sidebar).getByRole("link", { name: "Cargos" }),
    ).toBeInTheDocument();
    await browserUser.click(
      within(sidebar).getByRole("button", { name: "GTI" }),
    );
    expect(
      within(sidebar).getByRole("link", { name: "Perfis e Permissões" }),
    ).toBeInTheDocument();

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
      "bg-surface",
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
      "justify-end",
      "pr-3",
    );
    expect(screen.getByTestId("authenticated-content-scroll")).toHaveClass(
      "relative",
      "overflow-y-auto",
    );
    expect(header).toHaveClass("h-12");
    expect(screen.getByRole("main")).not.toHaveClass("overflow-y-auto");
    expect(within(header).getByLabelText("Notificações")).toBeInTheDocument();
  });

  it("abre o menu de perfil acessível com avatar de fallback", async () => {
    const browserUser = userEvent.setup();

    render(
      <AuthenticatedLayout user={user} logoutAction={vi.fn()}>
        <p>Conteúdo privado</p>
      </AuthenticatedLayout>,
    );

    const profileTrigger = screen.getByRole("button", {
      name: "Perfil: Administrador",
    });
    expect(
      profileTrigger.querySelector("[data-slot='avatar-fallback']"),
    ).toHaveTextContent("AD");
    expect(
      profileTrigger.querySelector("[data-profile-menu-disclosure]"),
    ).toHaveClass("ml-auto", "text-muted");

    await browserUser.click(profileTrigger);

    expect(screen.getByRole("menu")).toBeInTheDocument();
    expect(
      screen.queryByRole("menuitem", { name: "Editar perfil" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("menuitemradio", { name: "Claro" }),
    ).toHaveAttribute("data-state", "checked");
    expect(
      screen.getAllByText("a***@cifraengenharia.com.br").length,
    ).toBeGreaterThan(1);

    await browserUser.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(profileTrigger).toHaveFocus();
  });

  it("altera o tema pelo menu de perfil", async () => {
    const browserUser = userEvent.setup();

    render(
      <AuthenticatedLayout user={user} logoutAction={vi.fn()}>
        <p>Conteúdo privado</p>
      </AuthenticatedLayout>,
    );

    await browserUser.click(
      screen.getByRole("button", { name: "Perfil: Administrador" }),
    );
    await browserUser.click(
      screen.getByRole("menuitemradio", { name: "Escuro" }),
    );
    expect(document.documentElement).toHaveClass("dark");

    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Perfil: Administrador" }),
    ).toHaveFocus();

    await browserUser.click(
      screen.getByRole("button", { name: "Perfil: Administrador" }),
    );
    await browserUser.click(
      screen.getByRole("menuitemradio", { name: "Claro" }),
    );
    expect(document.documentElement).not.toHaveClass("dark");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Perfil: Administrador" }),
    ).toHaveFocus();
  });

  it("disponibiliza o menu de perfil na sidebar compacta e no drawer móvel", async () => {
    const browserUser = userEvent.setup();

    render(
      <AuthenticatedLayout user={user} logoutAction={vi.fn()}>
        <p>Conteúdo privado</p>
      </AuthenticatedLayout>,
    );

    await browserUser.click(
      screen.getByRole("button", { name: "Recolher sidebar" }),
    );
    const compactSidebar = screen.getByTestId("desktop-sidebar");
    await browserUser.click(
      within(compactSidebar).getByRole("button", {
        name: "Perfil: Administrador",
      }),
    );
    expect(screen.getByRole("menu")).toBeInTheDocument();
    await browserUser.keyboard("{Escape}");

    await browserUser.click(screen.getByRole("button", { name: "Abrir menu" }));
    const drawer = screen.getByRole("dialog", { name: "Navegação principal" });
    await browserUser.click(
      within(drawer).getByRole("button", { name: "Perfil: Administrador" }),
    );
    expect(screen.getByRole("menu")).toBeInTheDocument();
  });

  it("mantém os ícones e os acessos contextuais na sidebar compacta", async () => {
    const browserUser = userEvent.setup();

    render(
      <AuthenticatedLayout
        user={user}
        permissions={licitacoesPermissions}
        logoutAction={vi.fn()}
      >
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
    expect(screen.getByTestId("navigation-tooltip-portais")).toHaveTextContent(
      "Portais",
    );

    await browserUser.click(screen.getByRole("button", { name: "Licitações" }));
    const licitacoesMenu = screen.getByTestId("navigation-flyout-licitações");
    expect(
      within(licitacoesMenu).getByRole("menuitem", { name: "Contratos" }),
    ).toHaveAttribute("href", "/licitacoes/contratos");
    expect(
      within(licitacoesMenu).getByRole("menuitem", { name: "Clientes" }),
    ).toHaveAttribute("href", "/licitacoes/clientes");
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

  it.each(["click", "Enter", " "])(
    "mantém o formulário conectado ao sair via %s",
    async (activation) => {
      const browserUser = userEvent.setup();
      const logoutAction = vi.fn().mockResolvedValue(undefined);

      render(
        <AuthenticatedLayout user={user} logoutAction={logoutAction}>
          <p>Conteúdo privado</p>
        </AuthenticatedLayout>,
      );

      await browserUser.click(
        screen.getByRole("button", { name: "Perfil: Administrador" }),
      );
      const logoutButton = screen.getByRole("menuitem", { name: "Sair" });
      const logoutForm = logoutButton.closest("form");
      if (activation === "click") {
        await browserUser.click(logoutButton);
      } else {
        logoutButton.focus();
        await browserUser.keyboard(activation === "Enter" ? "{Enter}" : " ");
      }

      expect(logoutForm).toBeInTheDocument();
      await waitFor(() => expect(logoutAction).toHaveBeenCalledOnce());
    },
  );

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

  it("exibe nome, avatar privado e opção Editar perfil para usuário regular", async () => {
    const browserUser = userEvent.setup();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            id: "11111111-1111-4111-8111-111111111111",
            nome: "Maria Silva",
            email: "maria@cifraengenharia.com.br",
            telefoneFuncional: "(81) 99999-8888",
            fotoId: "11111111-1111-4111-8111-111111111111",
            versao: 1,
            podeAlterarSenha: true,
          }),
          { status: 200 },
        ),
      ),
    );

    render(
      <AuthenticatedLayout
        user={{
          identificacao: "m***@cifraengenharia.com.br",
          tipoUsuario: "REGULAR",
          nome: "Maria Silva",
          fotoId: "11111111-1111-4111-8111-111111111111",
        }}
        logoutAction={vi.fn()}
      >
        <p>Conteúdo privado</p>
      </AuthenticatedLayout>,
    );

    const profileTrigger = screen.getByRole("button", {
      name: "Perfil: Maria Silva",
    });
    expect(profileTrigger).toHaveTextContent("Maria Silva");
    expect(profileTrigger).not.toHaveTextContent("52998224725");

    await browserUser.click(profileTrigger);
    const editItem = screen.getByRole("menuitem", { name: "Editar perfil" });
    await browserUser.click(editItem);

    expect(
      await screen.findByRole("dialog", { name: "Editar perfil" }),
    ).toBeInTheDocument();
  });
});
