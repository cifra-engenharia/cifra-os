import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { QueryProvider } from "@/core/query/query-provider";

import { CargosPageContent } from "./cargos-page-content";

vi.mock("../cargos.actions", () => ({
  INITIAL_CARGO_ACTION_STATE: { status: "INICIAL" },
  createCargoAction: vi.fn(),
  updateCargoAction: vi.fn(),
  inactivateCargoAction: vi.fn(),
  reactivateCargoAction: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));

const fullCapabilities = {
  criar: true,
  editar: true,
  inativar: true,
  reativar: true,
};

function renderWithQuery(ui: React.ReactNode) {
  return render(ui, { wrapper: QueryProvider });
}

afterEach(cleanup);

describe("CargosPageContent", () => {
  it("exibe listagem, filtros, status e ações permitidas", async () => {
    const browserUser = userEvent.setup();

    renderWithQuery(
      <CargosPageContent
        items={[
          {
            id: crypto.randomUUID(),
            nome: "Gerente de contratos",
            categoria: "GERENCIA",
            ativo: true,
            versao: 1,
          },
        ]}
        total={1}
        pagina={1}
        totalPages={1}
        busca=""
        status="TODOS"
        capabilities={fullCapabilities}
      />,
    );

    expect(screen.getByRole("heading", { name: "Cargos" })).toBeInTheDocument();
    const breadcrumb = screen.getByRole("navigation", { name: "breadcrumb" });
    expect(breadcrumb).toHaveTextContent("RH/DP");
    expect(breadcrumb).toHaveTextContent("Cargos");
    expect(
      screen.getByRole("button", { name: "Novo cargo" }),
    ).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Buscar por nome")).toBeInTheDocument();
    const statusSelect = screen.getByRole("combobox", {
      name: "Filtrar por status",
    });
    expect(statusSelect).toHaveTextContent("Todos os status");

    await browserUser.click(statusSelect);
    await browserUser.click(screen.getByRole("option", { name: "Ativos" }));
    expect(statusSelect).toHaveTextContent("Ativos");
    expect(screen.getAllByText("Gerente de contratos")).not.toHaveLength(0);
    expect(screen.getAllByText("Ativo")).not.toHaveLength(0);
  });

  it("abre o modal de criação e preserva o estado vazio", () => {
    renderWithQuery(
      <CargosPageContent
        items={[]}
        total={0}
        pagina={1}
        totalPages={1}
        busca=""
        status="TODOS"
        capabilities={fullCapabilities}
      />,
    );

    expect(screen.getByText("Nenhum cargo encontrado")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Novo cargo" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Novo cargo" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("combobox", { name: "Categoria" }),
    ).toHaveTextContent("Operacional");
  });

  it("oculta comandos sem permissão", () => {
    renderWithQuery(
      <CargosPageContent
        items={[
          {
            id: crypto.randomUUID(),
            nome: "Analista",
            categoria: "ADMINISTRATIVO",
            ativo: true,
            versao: 1,
          },
        ]}
        total={1}
        pagina={1}
        totalPages={1}
        busca=""
        status="TODOS"
        capabilities={{
          criar: false,
          editar: false,
          inativar: false,
          reativar: false,
        }}
      />,
    );

    expect(screen.queryByRole("button", { name: "Novo cargo" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Editar" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Inativar" })).toBeNull();
  });
});
