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
  dtInicioVigCont: "2026-01-01T00:00:00.000Z",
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
  it("não oferece configuração e mantém filtros de vigência disponíveis", async () => {
    render(<ContratosPageContent {...baseProps} canViewValues={false} />);
    expect(
      screen.queryByRole("button", { name: /Configura/ }),
    ).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Mais filtros/ }));
    expect(screen.getByLabelText("Filtrar por semáforo")).toBeEnabled();
    expect(
      screen.getByLabelText("Filtrar por status de vigência"),
    ).toBeEnabled();
  });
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

  it("exibe incompleto e reativa sem preencher código fictício", async () => {
    const browserUser = userEvent.setup();
    render(
      <ContratosPageContent
        {...baseProps}
        canViewValues={false}
        canReactivate
        items={[
          {
            ...item,
            nomeFantasia: null,
            codigo: null,
            contrato: null,
            cliente: null,
            estado: null,
            gestor: null,
            dtInicioVigCont: null,
            vigencia: null,
            ativo: false,
          },
        ]}
      />,
    );
    expect(
      screen.getAllByText("Contrato sem identificação — contrato-id"),
    ).toHaveLength(2);
    expect(screen.getAllByText("Vigência não informada")).toHaveLength(2);
    await browserUser.click(
      screen.getAllByRole("button", { name: "Reativar" })[0],
    );
    expect(screen.getByLabelText("Código")).toHaveValue("");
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
it("preserva estado e vigência ao recolher e pesquisar, sem reenviar a página", async () => {
  render(
    <ContratosPageContent
      {...baseProps}
      canViewValues={false}
      filters={{
        ...baseProps.filters,
        estadoId: "estado-id",
        statusVigencia: "REGULAR",
        pagina: 2,
      }}
    />,
  );
  await userEvent.click(screen.getByRole("button", { name: /Mais filtros/ }));
  await userEvent.type(screen.getByLabelText("Buscar contratos"), "agreste");
  await userEvent.click(screen.getByRole("button", { name: "Filtrar" }));
  expect(navigation.push).toHaveBeenCalledWith(
    "/licitacoes/contratos?busca=agreste&estadoId=estado-id&statusVigencia=REGULAR",
  );
  await userEvent.click(
    screen.getByRole("button", { name: /Remover.*Pernambuco/ }),
  );
  expect(navigation.push).toHaveBeenLastCalledWith(
    "/licitacoes/contratos?statusVigencia=REGULAR",
  );
});
it("descarta a edição móvel ao cancelar e aplica só os critérios confirmados", async () => {
  const previous = window.matchMedia;
  window.matchMedia = vi.fn(
    () =>
      ({
        matches: true,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }) as unknown as MediaQueryList,
  );
  try {
    const user = userEvent.setup();
    render(<ContratosPageContent {...baseProps} canViewValues={false} />);
    const open = screen.getByRole("button", { name: "Filtros" });
    await user.click(open);
    await user.click(screen.getByLabelText("Filtrar por status de vigência"));
    await user.click(screen.getByRole("option", { name: "Regular" }));
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(navigation.push).not.toHaveBeenCalled();
    await user.click(open);
    expect(
      screen.getByLabelText("Filtrar por status de vigência"),
    ).toHaveTextContent("Todos os status de vigência");
    await user.click(screen.getByLabelText("Filtrar por estado"));
    await user.click(screen.getByRole("option", { name: "Pernambuco" }));
    await user.click(screen.getByRole("button", { name: "Aplicar" }));
    expect(navigation.push).toHaveBeenCalledWith(
      "/licitacoes/contratos?estadoId=estado-id",
    );
  } finally {
    window.matchMedia = previous;
  }
}, 15000);
it("exporta a consulta confirmada sem incluir página e edições pendentes", async () => {
  const fetch = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(new Response(null, { status: 403 }));
  try {
    render(
      <ContratosPageContent
        {...baseProps}
        canViewValues
        filters={{
          ...baseProps.filters,
          busca: "agreste",
          estadoId: "estado-id",
          pagina: 2,
        }}
      />,
    );
    await userEvent.type(
      screen.getByLabelText("Buscar contratos"),
      " pendente",
    );
    await userEvent.click(screen.getByRole("button", { name: "Exportar CSV" }));
    expect(fetch).toHaveBeenCalledWith(
      "/api/licitacoes/contratos/exportacao?busca=agreste&estadoId=estado-id",
    );
  } finally {
    fetch.mockRestore();
  }
});
