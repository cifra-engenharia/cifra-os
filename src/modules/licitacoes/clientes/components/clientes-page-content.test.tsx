import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { QueryProvider } from "@/core/query/query-provider";

import { ClientesPageContent } from "./clientes-page-content";

vi.mock("../clientes.actions", () => ({
  createClienteAction: vi.fn(),
  updateClienteAction: vi.fn(),
  inactivateClienteAction: vi.fn(),
  reactivateClienteAction: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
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

describe("ClientesPageContent", () => {
  it("exibe listagem, filtros, status e ações permitidas", async () => {
    const browserUser = userEvent.setup();
    renderWithQuery(
      <ClientesPageContent
        items={[
          {
            id: crypto.randomUUID(),
            nome: "Companhia de Saneamento",
            cnpj: null,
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

    expect(
      screen.getByRole("heading", { name: "Clientes" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Novo cliente" }),
    ).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Buscar por nome")).toBeInTheDocument();
    const statusSelect = screen.getByRole("combobox", {
      name: "Filtrar por status",
    });
    await browserUser.click(statusSelect);
    await browserUser.click(screen.getByRole("option", { name: "Ativos" }));
    expect(statusSelect).toHaveTextContent("Ativos");
    expect(screen.getAllByText("Companhia de Saneamento")).not.toHaveLength(0);
    expect(screen.getAllByText("Ativo")).not.toHaveLength(0);
    expect(screen.getAllByRole("button", { name: "Editar" })).not.toHaveLength(
      0,
    );
    expect(screen.getByRole("columnheader", { name: "Nome" })).toHaveClass(
      "w-auto",
    );
    expect(screen.getByRole("columnheader", { name: "Status" })).toHaveClass(
      "w-auto",
    );
    expect(screen.getByRole("columnheader", { name: "Ações" })).toHaveClass(
      "w-px",
      "whitespace-nowrap",
      "text-left",
    );
    const clienteRow = screen.getAllByRole("row")[1]!;
    const actionsCell = within(clienteRow).getAllByRole("cell")[2]!;
    expect(actionsCell).toHaveClass("w-px", "whitespace-nowrap");
    expect(actionsCell.firstElementChild).toHaveClass("justify-start");
    expect(
      screen
        .getAllByRole("button", { name: "Inativar" })[0]
        ?.querySelector(".tabler-icon-power"),
    ).toBeInTheDocument();
  });

  it("cria e edita Cliente exclusivamente em modal", () => {
    const item = {
      id: crypto.randomUUID(),
      nome: "Companhia de Saneamento",
      cnpj: null,
      ativo: true,
      versao: 1,
    };
    renderWithQuery(
      <ClientesPageContent
        items={[item]}
        total={1}
        pagina={1}
        totalPages={1}
        busca=""
        status="TODOS"
        capabilities={fullCapabilities}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Novo cliente" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Novo cliente" }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Fechar" }));
    fireEvent.click(screen.getAllByRole("button", { name: "Editar" })[0]!);
    expect(
      screen.getByRole("heading", { name: "Editar cliente" }),
    ).toBeInTheDocument();
    expect(screen.getByDisplayValue(item.nome)).toBeInTheDocument();
  });

  it("pede confirmação explícita antes de inativar", () => {
    renderWithQuery(
      <ClientesPageContent
        items={[
          {
            id: crypto.randomUUID(),
            nome: "Cliente ativo",
            cnpj: null,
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

    fireEvent.click(screen.getAllByRole("button", { name: "Inativar" })[0]!);
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Inativar cliente?" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Confirmar inativação" }),
    ).toBeInTheDocument();
  });

  it("diferencia cadastro vazio de resultado vazio dos filtros", () => {
    const { rerender } = renderWithQuery(
      <ClientesPageContent
        items={[]}
        total={0}
        pagina={1}
        totalPages={1}
        busca=""
        status="TODOS"
        capabilities={fullCapabilities}
      />,
    );
    expect(screen.getByText("Nenhum cliente cadastrado")).toBeInTheDocument();

    rerender(
      <ClientesPageContent
        items={[]}
        total={0}
        pagina={1}
        totalPages={1}
        busca="companhia"
        status="TODOS"
        capabilities={fullCapabilities}
      />,
    );
    expect(
      screen.getByText("Nenhum cliente corresponde aos filtros"),
    ).toBeInTheDocument();
  });

  it("oculta comandos sem permissão", () => {
    renderWithQuery(
      <ClientesPageContent
        items={[
          {
            id: crypto.randomUUID(),
            nome: "Cliente restrito",
            cnpj: null,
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

    expect(screen.queryByRole("button", { name: "Novo cliente" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Editar" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Inativar" })).toBeNull();
  });
});
it("orienta quem só consulta sem sugerir cadastro", () => {
  renderWithQuery(
    <ClientesPageContent
      items={[]}
      total={0}
      pagina={1}
      totalPages={1}
      busca=""
      status="TODOS"
      capabilities={{ ...fullCapabilities, criar: false }}
    />,
  );
  expect(screen.queryByText(/Cadastre o primeiro/)).toBeNull();
  expect(screen.queryByRole("button", { name: "Novo cliente" })).toBeNull();
});
