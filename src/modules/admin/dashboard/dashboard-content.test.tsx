import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import userEvent from "@testing-library/user-event";
import { DashboardContent, DashboardUnavailable } from "./dashboard-content";
import type { DashboardData } from "./dashboard.service";
afterEach(cleanup);
const empty: DashboardData = {
  atualizadoEm: "2026-11-12T15:00:00.000Z",
  inicio: "2026-11-05T15:00:00.000Z",
  capabilities: { criarUsuario: true, perfis: true },
  usuarios: {
    total: 0,
    porStatus: { ATIVO: 0, INATIVO: 0, AGUARDANDO_ACESSO: 0 },
    aguardando: [],
  },
  pendencias: { abertas: 0, emAnalise: 0, criticas: 0, recentes: [] },
  auditoria: { total: 0, alta: 0, eventos: [] },
};
describe("dashboard visual", () => {
  it("oferece recarga só por ícone com tooltip no hover e no foco", async () => {
    const user = userEvent.setup();
    render(<DashboardContent data={empty} />);
    const reload = screen.getByRole("button", { name: "Recarregar dashboard" });
    expect(reload.textContent).toBe("");
    expect(reload.querySelector("svg")).not.toBeNull();
    expect(reload.closest("form")).toHaveAttribute("action", "/administracao");
    await user.hover(reload);
    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      "Recarregar dashboard",
    );
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    await user.unhover(reload);
    await user.tab();
    expect(reload).toHaveFocus();
    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      "Recarregar dashboard",
    );
  });
  it("representa proporções reais com legendas textuais", () => {
    render(
      <DashboardContent
        data={{
          ...empty,
          usuarios: {
            total: 6,
            porStatus: { ATIVO: 5, INATIVO: 1, AGUARDANDO_ACESSO: 0 },
            aguardando: [],
          },
          auditoria: { total: 37, alta: 20, eventos: [] },
        }}
      />,
    );
    const users = screen.getByRole("img", {
      name: "Distribuição de usuários: 5 ativos, 1 inativos, 0 aguardando acesso",
    });
    expect(users.querySelectorAll("circle[data-segment]")).toHaveLength(2);
    expect(
      Number(
        users
          .querySelector("[data-segment='ATIVO']")
          ?.getAttribute("stroke-dasharray")
          ?.split(" ")[0],
      ),
    ).toBeCloseTo((100 * 5) / 6);
    const audit = screen.getByRole("img", {
      name: "Auditoria: 20 eventos de alta criticidade e 17 demais eventos",
    });
    expect(audit.querySelector("[data-segment='alta']")).toHaveStyle({
      width: `${(20 / 37) * 100}%`,
    });
    expect(screen.getByText("Demais eventos")).toBeInTheDocument();
  });
  it("gráficos vazios não simulam distribuição nem dividem por zero", () => {
    const { container } = render(<DashboardContent data={empty} />);
    expect(screen.getByText("Nenhum usuário cadastrado.")).toBeInTheDocument();
    expect(
      screen.getByText("Nenhum evento administrativo nos últimos sete dias."),
    ).toBeInTheDocument();
    expect(container.innerHTML).not.toMatch(/NaN|Infinity/);
    expect(container.querySelectorAll("[data-segment]")).toHaveLength(0);
  });
  it("oculta gráficos de fontes não autorizadas", () => {
    render(
      <DashboardContent
        data={{
          atualizadoEm: empty.atualizadoEm,
          inicio: empty.inicio,
          capabilities: { criarUsuario: false, perfis: false },
          pendencias: empty.pendencias,
        }}
      />,
    );
    expect(
      screen.queryByRole("img", { name: /Distribuição de usuários/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: /Auditoria nos últimos/ }),
    ).not.toBeInTheDocument();
  });
  it("mostra zeros, estados vazios, horário local e atalhos reais", () => {
    render(<DashboardContent data={empty} />);
    expect(
      screen.getByRole("heading", { name: "Dashboard Administrativo" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Ver usuários aguardando acesso" }),
    ).toHaveAttribute(
      "href",
      "/administracao/usuarios?status=AGUARDANDO_ACESSO",
    );
    expect(
      screen.getByText("Nenhuma pendência crítica em aberto."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Ver auditoria de alta criticidade" }),
    ).toHaveAttribute("href", "/administracao/auditoria?criticidade=ALTA");
    expect(screen.getByText(/12\/11\/2026.*12:00/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Criar usuário" })).toHaveAttribute(
      "href",
      "/administracao/usuarios?acao=criar",
    );
    expect(
      screen.getByRole("link", { name: "Gerenciar perfis" }),
    ).toHaveAttribute("href", "/gti/perfis-permissoes");
    expect(
      within(screen.getByRole("region", { name: "Usuários" })).getByText("0"),
    ).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Usuários" })).toHaveTextContent(
      "Nenhum usuário cadastrado.",
    );
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(
      screen.queryByText("Distribuição de usuários"),
    ).not.toBeInTheDocument();
  });
  it("prioriza pendências críticas antes das distribuições", () => {
    render(
      <DashboardContent
        data={{
          ...empty,
          pendencias: {
            abertas: 1,
            emAnalise: 2,
            criticas: 1,
            recentes: [
              {
                id: "p",
                modulo: "RH",
                status: "ABERTA",
                descricao: "Revisar acesso",
                createdAt: empty.atualizadoEm,
              },
            ],
          },
          auditoria: { total: 8, alta: 0, eventos: [] },
        }}
      />,
    );
    expect(screen.getByText("Revisar acesso")).toAppearBefore(
      screen.getByRole("img"),
    );
    expect(
      screen.getByRole("region", { name: "Pendências em aberto" }),
    ).toHaveTextContent("3");
    expect(
      screen.queryByText("Distribuição de usuários"),
    ).not.toBeInTheDocument();
  });
  it("acesso somente ao dashboard não mostra fontes nem atalhos protegidos", () => {
    render(
      <DashboardContent
        data={{
          atualizadoEm: empty.atualizadoEm,
          inicio: empty.inicio,
          capabilities: { criarUsuario: false, perfis: false },
        }}
      />,
    );
    expect(
      screen.queryByRole("heading", { name: "Usuários" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText("Eventos de alta criticidade"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Criar usuário" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Gerenciar perfis" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(/não possui permissão para consultar os indicadores/),
    ).toBeInTheDocument();
  });
  it("renderiza dados textuais sem executar HTML", () => {
    render(
      <DashboardContent
        data={{
          ...empty,
          auditoria: {
            total: 8,
            alta: 1,
            eventos: [
              {
                id: "1",
                resumo: "<script>invasao</script>",
                createdAt: empty.atualizadoEm,
              },
            ],
          },
        }}
      />,
    );
    expect(screen.getByText("<script>invasao</script>")).toBeInTheDocument();
    expect(document.querySelector("script")).toBeNull();
    expect(
      within(
        screen.getByRole("region", { name: "Eventos de auditoria" }),
      ).getByText("8"),
    ).toBeInTheDocument();
  });
  it("erro oferece recarga sem apresentar números ou detalhes internos", () => {
    render(<DashboardUnavailable />);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Não foi possível carregar os indicadores",
    );
    expect(
      screen.getByRole("button", { name: "Recarregar dashboard" }),
    ).toHaveAttribute("type", "submit");
    expect(screen.queryByText("0")).not.toBeInTheDocument();
  });
});
