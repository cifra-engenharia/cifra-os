import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

vi.mock("../contratos.actions", () => ({
  inactivateContratoAction: vi.fn(),
  reactivateContratoAction: vi.fn(),
}));

import { ContratosPageContent } from "./contratos-page-content";

const navigation = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: navigation.push }),
}));

vi.mock("@/modules/licitacoes/vigencia/vigencia.actions", () => ({
  createFaixaVigenciaAction: vi.fn(),
  updateFaixaVigenciaAction: vi.fn(),
  inactivateFaixaVigenciaAction: vi.fn(),
  reorderFaixasVigenciaAction: vi.fn(),
}));

const item = {
  id: "contrato-id",
  codigo: "ct-001",
  nomeFantasia: "Operação Agreste",
  contrato: "Contrato Administrativo nº 001/2026",
  cliente: { id: "cliente-id", nome: "Compesa" },
  estado: { id: "estado-id", uf: "PE", nome: "Pernambuco" },
  gestor: { id: "gestor-id", nome: "Maria Gestora" },
  situacao: "ATIVO" as const,
  dtInicioCont: "2026-01-01T00:00:00.000Z",
  dtEncVigCont: "2026-12-31T00:00:00.000Z",
  ativo: true,
  versao: 1,
  valorContratual: null,
  vigencia: {
    diasRestantesVigencia: 128,
    statusVigencia: "REGULAR" as const,
    semaforo: "VERDE" as const,
  },
};

const baseProps = {
  items: [item],
  total: 1,
  pagina: 1,
  totalPages: 1,
  filters: {
    busca: "",
    status: "TODOS" as const,
    situacao: "TODAS" as const,
    estadoId: null,
    clienteId: null,
    gestorId: null,
    diretorId: null,
    statusVigencia: "TODOS" as const,
    semaforo: "TODOS" as const,
    pagina: 1,
  },
  references: {
    estados: [{ id: "estado-id", uf: "PE", nome: "Pernambuco" }],
    clientes: [{ id: "cliente-id", nome: "Compesa" }],
    gestores: [{ id: "gestor-id", nome: "Maria Gestora" }],
    diretores: [{ id: "diretor-id", nome: "João Diretor" }],
  },
  vigenciaConfiguration: { status: "VALIDA" as const, problemas: [] },
  canViewVigencia: false,
  canCreate: false,
};

beforeAll(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

afterAll(() => {
  vi.unstubAllGlobals();
});

afterEach(cleanup);
beforeEach(() => vi.clearAllMocks());

describe("ContratosPageContent", () => {
  it("prioriza nome fantasia, preserva identificação formal e navega para detalhes", () => {
    render(<ContratosPageContent {...baseProps} canViewValues={false} />);

    expect(
      screen.getByRole("heading", { name: "Contratos" }),
    ).toBeInTheDocument();
    expect(screen.getAllByText("Operação Agreste")).not.toHaveLength(0);
    expect(
      screen.getAllByText("Contrato Administrativo nº 001/2026"),
    ).not.toHaveLength(0);
    expect(
      screen.getAllByRole("link", { name: /visualizar operação agreste/i })[0],
    ).toHaveAttribute("href", "/licitacoes/contratos/contrato-id");
    expect(
      screen.getByPlaceholderText(
        "Buscar por código, nome fantasia ou contrato...",
      ),
    ).toBeInTheDocument();
  });

  it("oferece a configuração de vigência somente quando autorizada", () => {
    const { rerender } = render(
      <ContratosPageContent {...baseProps} canViewValues={false} />,
    );

    expect(
      screen.queryByRole("button", { name: "Configuração de vigência" }),
    ).toBeNull();

    rerender(
      <ContratosPageContent
        {...baseProps}
        canViewValues={false}
        canViewVigencia
      />,
    );
    expect(
      screen.getByRole("button", { name: "Configuração de vigência" }),
    ).toBeInTheDocument();
  });

  it("mantém a coluna financeira mascarada e explica a restrição", () => {
    render(<ContratosPageContent {...baseProps} canViewValues={false} />);

    expect(screen.getAllByText("R$ ••••••••")).not.toHaveLength(0);
    expect(
      screen.getAllByTitle(
        "Você não possui permissão para visualizar valores contratuais.",
      ),
    ).not.toHaveLength(0);
    expect(screen.queryByText("R$ 125.000,50")).toBeNull();
  });

  it("oferece a exportação somente para quem pode visualizar valores", () => {
    const { rerender } = render(
      <ContratosPageContent {...baseProps} canViewValues={false} />,
    );
    expect(screen.queryByRole("button", { name: "Exportar CSV" })).toBeNull();

    rerender(<ContratosPageContent {...baseProps} canViewValues />);
    expect(
      screen.getByRole("button", { name: "Exportar CSV" }),
    ).toBeInTheDocument();
  });

  it("formata o valor quando o backend autoriza sua visualização", () => {
    render(
      <ContratosPageContent
        {...baseProps}
        items={[{ ...item, valorContratual: "125000.50" }]}
        canViewValues
      />,
    );

    expect(screen.getAllByText("R$ 125.000,50")).not.toHaveLength(0);
    expect(screen.queryByText("R$ ••••••••")).toBeNull();
  });

  it("coloca Estado em Mais filtros e permite pesquisar pelo nome", async () => {
    const browserUser = userEvent.setup();
    render(<ContratosPageContent {...baseProps} canViewValues={false} />);

    expect(
      screen.queryByRole("combobox", { name: "Filtrar por estado" }),
    ).toBeNull();

    await browserUser.click(
      screen.getByRole("button", { name: "Mais filtros" }),
    );
    const estadoFilter = screen.getByRole("combobox", {
      name: "Filtrar por estado",
    });
    await browserUser.click(estadoFilter);
    await browserUser.type(
      screen.getByPlaceholderText("Buscar por nome do Estado..."),
      "Pernambuco",
    );

    expect(
      screen.getByRole("option", { name: "Pernambuco" }),
    ).toBeInTheDocument();
  });

  it("oferece os filtros principais e preserva seu estado na paginação", () => {
    render(
      <ContratosPageContent
        {...baseProps}
        pagina={2}
        totalPages={3}
        filters={{
          ...baseProps.filters,
          busca: "agreste",
          status: "ATIVO",
          situacao: "SUSPENSO",
          estadoId: "estado-id",
          clienteId: "cliente-id",
          gestorId: "gestor-id",
          diretorId: "diretor-id",
          statusVigencia: "REGULAR",
          semaforo: "VERDE",
          pagina: 2,
        }}
        canViewValues={false}
      />,
    );

    expect(
      screen.getByRole("combobox", { name: "Filtrar por status do registro" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("combobox", { name: "Filtrar por situação" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("combobox", { name: "Filtrar por estado" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("combobox", { name: "Filtrar por cliente" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("combobox", { name: "Filtrar por gestor" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("combobox", { name: "Filtrar por diretor" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("combobox", { name: "Filtrar por status de vigência" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("combobox", { name: "Filtrar por semáforo" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Anterior" })).toHaveAttribute(
      "href",
      expect.stringContaining(
        "busca=agreste&status=ATIVO&situacao=SUSPENSO&estadoId=estado-id&clienteId=cliente-id&gestorId=gestor-id&diretorId=diretor-id&statusVigencia=REGULAR&semaforo=VERDE&pagina=1",
      ),
    );
    expect(screen.getByRole("link", { name: "Próxima" })).toHaveAttribute(
      "href",
      expect.stringContaining("pagina=3"),
    );
  });

  it("apresenta somente o status resumido e o semáforo recebidos do backend", () => {
    render(<ContratosPageContent {...baseProps} canViewValues={false} />);

    expect(screen.getAllByText("Regular")).not.toHaveLength(0);
    expect(screen.getAllByLabelText("Semáforo verde")).not.toHaveLength(0);
    expect(screen.queryByText("128 dias restantes")).not.toBeInTheDocument();
    expect(
      screen.queryByText("01/01/2026 → 31/12/2026"),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Registro ativo")).not.toBeInTheDocument();
    expect(screen.queryByText("Status do registro")).not.toBeInTheDocument();
  });

  it("mantém a ação de inativar compacta e destacada em vermelho", () => {
    render(
      <ContratosPageContent
        {...baseProps}
        canInactivate
        canViewValues={false}
      />,
    );

    const actions = screen.getAllByRole("button", { name: "Inativar" });
    expect(actions).toHaveLength(2);
    actions.forEach((action) => {
      expect(action).toHaveClass("text-danger-foreground");
      expect(action).toHaveClass("items-center", "py-0.5");
      expect(action).not.toHaveClass("h-10", "border", "rounded-xl");
      expect(action.querySelector("svg")).toBeInTheDocument();
    });

    expect(
      screen.getAllByRole("link", { name: "Visualizar Operação Agreste" })[1],
    ).not.toHaveClass("h-9");
  });

  it("usa apresentação neutra para Contrato vencido", () => {
    render(
      <ContratosPageContent
        {...baseProps}
        items={[
          {
            ...item,
            vigencia: {
              diasRestantesVigencia: -12,
              statusVigencia: "VENCIDO",
              semaforo: null,
            },
          },
        ]}
        canViewValues={false}
      />,
    );

    const badge = screen.getAllByText("Vencido")[0];
    expect(badge).toHaveClass("bg-surface-strong", "text-secondary");
    expect(screen.queryByText("Vencido há 12 dias")).not.toBeInTheDocument();
    expect(
      screen.queryByText("01/01/2026 → 31/12/2026"),
    ).not.toBeInTheDocument();
  });

  it("explica quando a configuração impede classificação e filtros derivados", async () => {
    const browserUser = userEvent.setup();
    render(
      <ContratosPageContent
        {...baseProps}
        items={[{ ...item, vigencia: null }]}
        vigenciaConfiguration={{
          status: "INVALIDA",
          problemas: ["A última faixa precisa ficar sem limite máximo."],
        }}
        canViewValues={false}
      />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Classificação de vigência indisponível",
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "A última faixa precisa ficar sem limite máximo.",
    );
    expect(screen.getAllByText("Classificação indisponível")).not.toHaveLength(
      0,
    );

    await browserUser.click(
      screen.getByRole("button", { name: "Mais filtros" }),
    );
    expect(
      screen.getByRole("combobox", { name: "Filtrar por status de vigência" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("combobox", { name: "Filtrar por semáforo" }),
    ).toBeDisabled();
  });

  it("diferencia ausência de cadastro de resultado vazio dos filtros", () => {
    const { rerender } = render(
      <ContratosPageContent
        {...baseProps}
        items={[]}
        total={0}
        canViewValues={false}
      />,
    );
    expect(screen.getByText("Nenhum contrato cadastrado")).toBeInTheDocument();

    rerender(
      <ContratosPageContent
        {...baseProps}
        items={[]}
        total={0}
        filters={{ ...baseProps.filters, busca: "agreste" }}
        canViewValues={false}
      />,
    );
    expect(
      screen.getByText("Nenhum contrato corresponde aos filtros"),
    ).toBeInTheDocument();
  });
});
