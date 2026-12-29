import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { QueryProvider } from "@/core/query/query-provider";

import {
  FuncionariosPageContent,
  type FuncionarioPresentation,
} from "./funcionarios-page-content";
import { createFuncionarioAction } from "../funcionarios.actions";
import { FuncionarioDialog } from "./funcionario-dialog";

vi.mock("../funcionarios.actions", () => ({
  createFuncionarioAction: vi.fn(),
  updatePessoaAction: vi.fn(),
  updateVinculoAction: vi.fn(),
  desligarFuncionarioAction: vi.fn(),
  readmitirFuncionarioAction: vi.fn(),
  alterarLotacaoAction: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const references = {
  cargos: [{ id: crypto.randomUUID(), nome: "Analista" }],
  contratos: [
    { id: crypto.randomUUID(), codigo: "cc-01", nome: "Obra Recife" },
  ],
};
const capabilities = {
  criar: true,
  editar: true,
  desligar: true,
  readmitir: true,
  importar: false,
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

function employee(active = true): FuncionarioPresentation {
  return {
    id: crypto.randomUUID(),
    nome: "Maria da Silva",
    cpf: "12345678901",
    logradouro: null,
    endereco: null,
    bairro: null,
    cidade: null,
    telefone: null,
    celular: null,
    cep: "50000000",
    sexo: "FEMININO",
    possuiDeficiencia: false,
    dataNascimento: "1990-01-10",
    idade: 36,
    versao: 1,
    vinculos: [
      {
        id: crypto.randomUUID(),
        codigo: "FUN-001",
        dataAdmissao: "2026-01-10",
        dataDesligamento: active ? null : "2026-07-31",
        prazoExperienciaDias: null,
        fimPrazoExperiencia: null,
        prorrogacaoDias: null,
        fimProrrogacao: null,
        versao: active ? 1 : 2,
        movimentacoes: [
          {
            inicioEm: "2026-01-10T12:00:00.000Z",
            fimEm: active ? null : "2026-07-31T12:00:00.000Z",
            origem: "MANUAL",
            cargo: references.cargos[0] ?? null,
            contrato: references.contratos[0]
              ? {
                  id: references.contratos[0].id,
                  codigo: references.contratos[0].codigo,
                  nome: references.contratos[0].nome,
                }
              : null,
          },
        ],
      },
    ],
  };
}

function renderPage(item = employee()) {
  return render(
    <QueryProvider>
      <FuncionariosPageContent
        items={[item]}
        references={references}
        total={1}
        pagina={1}
        totalPages={1}
        filters={{
          busca: "",
          situacao: "TODOS",
          cargoId: null,
          contratoId: null,
        }}
        capabilities={capabilities}
      />
    </QueryProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("FuncionariosPageContent", () => {
  it("exibe e opera os filtros shadcn de situação, cargo e centro de custo", async () => {
    const browserUser = userEvent.setup();
    const { container } = renderPage();
    expect(
      screen.getByRole("heading", { name: "Funcionários" }),
    ).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText("Nome, CPF ou código do vínculo"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("combobox", { name: "Filtrar por situação" }),
    ).toBeInTheDocument();
    const cargoFilter = screen.getByRole("combobox", {
      name: "Filtrar por cargo",
    });
    const costCenterFilter = screen.getByRole("combobox", {
      name: "Filtrar por centro de custo",
    });
    expect(cargoFilter).toHaveTextContent("Todos os cargos");
    expect(costCenterFilter).toHaveTextContent("Todos os centros de custo");

    await browserUser.click(cargoFilter);
    await browserUser.type(
      screen.getByPlaceholderText("Buscar cargo..."),
      "Analista",
    );
    await browserUser.click(screen.getByRole("option", { name: "Analista" }));
    expect(cargoFilter).toHaveTextContent("Analista");
    expect(
      container.querySelector<HTMLInputElement>('input[name="cargoId"]')?.value,
    ).toBe(references.cargos[0]?.id);

    expect(screen.getAllByText("Analista").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Obra Recife").length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: "Desligar" })).toBeNull();
    const more = screen.getAllByRole("button", { name: /Mais ações/ })[0]!;
    more.focus();
    await browserUser.keyboard("{Enter}");
    expect(
      await screen.findByRole("menuitem", { name: "Desligar" }),
    ).toBeVisible();
    expect(screen.getByRole("separator")).toBeInTheDocument();
    await browserUser.keyboard("{Escape}");
    await waitFor(() => expect(more).toHaveFocus());
  });

  it("abre e opera os campos padronizados no drawer de cadastro", async () => {
    const browserUser = userEvent.setup();
    renderPage();
    await browserUser.click(
      screen.getByRole("button", { name: "Novo funcionário" }),
    );
    const drawer = screen.getByRole("dialog");
    expect(drawer).toHaveClass("inset-y-2", "right-2", "rounded-2xl");
    expect(drawer).toHaveAttribute("data-vaul-custom-container", "true");
    expect(drawer.style.getPropertyValue("--initial-transform")).toBe(
      "calc(100% + 0.5rem)",
    );
    expect(
      screen.getByRole("heading", { name: "Novo funcionário" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/^Nome/)).toBeRequired();
    expect(screen.getByLabelText(/^CPF/)).toBeRequired();
    expect(screen.getByLabelText(/^CEP/)).toBeRequired();
    expect(screen.getByRole("combobox", { name: "Sexo" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Data de nascimento" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Data de admissão" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: "Fim do prazo de experiência (opcional)",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Fim da prorrogação (opcional)" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Logradouro (opcional)")).not.toBeRequired();
    expect(screen.getByLabelText("Telefone (opcional)")).not.toBeRequired();
    expect(
      screen.getByLabelText("Prazo de experiência (dias) (opcional)"),
    ).not.toBeRequired();
    expect(
      screen.getByRole("combobox", { name: "Cargo opcional" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("combobox", { name: "Centro de custo opcional" }),
    ).toBeInTheDocument();

    await browserUser.type(screen.getByLabelText(/^CPF/), "12345678901");
    await browserUser.type(screen.getByLabelText(/^CEP/), "50000000");
    await browserUser.type(
      screen.getByLabelText("Telefone (opcional)"),
      "8133334444",
    );
    await browserUser.type(
      screen.getByLabelText("Celular (opcional)"),
      "81999998888",
    );
    expect(screen.getByLabelText(/^CPF/)).toHaveValue("123.456.789-01");
    expect(screen.getByLabelText(/^CEP/)).toHaveValue("50000-000");
    expect(screen.getByLabelText("Telefone (opcional)")).toHaveValue(
      "(81) 3333-4444",
    );
    expect(screen.getByLabelText("Celular (opcional)")).toHaveValue(
      "(81) 99999-8888",
    );

    const sexSelect = screen.getByRole("combobox", { name: "Sexo" });
    await browserUser.click(sexSelect);
    await browserUser.click(screen.getByRole("option", { name: "Feminino" }));
    expect(sexSelect).toHaveTextContent("Feminino");

    const cargoCombobox = screen.getByRole("combobox", {
      name: "Cargo opcional",
    });
    await browserUser.click(cargoCombobox);
    await browserUser.click(screen.getByRole("option", { name: "Analista" }));
    expect(cargoCombobox).toHaveTextContent("Analista");

    await browserUser.click(
      screen.getByRole("button", { name: "Data de nascimento" }),
    );
    expect(screen.getByRole("grid")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /previous month/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /next month/i }),
    ).not.toBeInTheDocument();
    expect(
      document.querySelector<HTMLInputElement>('input[name="dataNascimento"]'),
    ).toHaveAttribute("type", "hidden");
  }, 10_000);

  it("mostra histórico e oferece readmissão somente sem vínculo ativo", async () => {
    renderPage(employee(false));
    expect(screen.queryByRole("button", { name: "Desligar" })).toBeNull();
    const user = userEvent.setup();
    await user.click(screen.getAllByRole("button", { name: /Mais ações/ })[0]!);
    expect(screen.queryByRole("menuitem", { name: "Desligar" })).toBeNull();
    await user.click(screen.getByRole("menuitem", { name: "Readmitir" }));
    expect(
      await screen.findByRole("heading", { name: "Readmitir funcionário" }),
    ).toBeInTheDocument();
    cleanup();
    renderPage(employee(false));
    fireEvent.click(screen.getAllByRole("button", { name: "Visualizar" })[0]!);
    expect(
      screen.getByRole("heading", { name: "Histórico do funcionário" }),
    ).toBeInTheDocument();
    expect(screen.getAllByText("FUN-001").length).toBeGreaterThan(0);
  });

  it("aguarda a animação de saída antes de desmontar o drawer", async () => {
    vi.useFakeTimers();
    const onClose = vi.fn();
    render(
      <QueryProvider>
        <FuncionarioDialog
          mode={{ type: "NOVO" }}
          references={references}
          onClose={onClose}
        />
      </QueryProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Fechar" }));
    expect(onClose).not.toHaveBeenCalled();

    await act(() => vi.advanceTimersByTimeAsync(499));
    expect(onClose).not.toHaveBeenCalled();

    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("preenche endereço pelo CEP sem alterar o campo manual", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          logradouro: "Rua do Futuro",
          bairro: "Madalena",
          cidade: "Recife",
        }),
      ),
    );
    const browserUser = userEvent.setup();

    render(
      <QueryProvider>
        <FuncionarioDialog
          mode={{ type: "NOVO" }}
          references={references}
          onClose={vi.fn()}
        />
      </QueryProvider>,
    );

    await browserUser.type(screen.getByLabelText(/^CEP/), "50000000");

    await waitFor(() => expect(fetchSpy).toHaveBeenCalledOnce());
    await waitFor(() =>
      expect(screen.getByLabelText("Logradouro (opcional)")).toHaveValue(
        "Rua do Futuro",
      ),
    );
    expect(screen.getByLabelText("Bairro (opcional)")).toHaveValue("Madalena");
    expect(screen.getByLabelText("Cidade (opcional)")).toHaveValue("Recife");
    expect(screen.getByLabelText("Endereço (opcional)")).toHaveValue("");
  });

  it("ignora uma resposta atrasada de CEP", async () => {
    let resolveFirst!: (response: Response) => void;
    let resolveSecond!: (response: Response) => void;
    const first = new Promise<Response>((resolve) => {
      resolveFirst = resolve;
    });
    const second = new Promise<Response>((resolve) => {
      resolveSecond = resolve;
    });
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockReturnValueOnce(first)
      .mockReturnValueOnce(second);
    const browserUser = userEvent.setup();

    render(
      <QueryProvider>
        <FuncionarioDialog
          mode={{ type: "NOVO" }}
          references={references}
          onClose={vi.fn()}
        />
      </QueryProvider>,
    );

    const cep = screen.getByLabelText(/^CEP/);
    await browserUser.type(cep, "50000000");
    await browserUser.clear(cep);
    await browserUser.type(cep, "51020000");
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(2));

    resolveSecond(
      new Response(
        JSON.stringify({
          logradouro: "Avenida Atual",
          bairro: "Boa Viagem",
          cidade: "Recife",
        }),
      ),
    );
    await waitFor(() =>
      expect(screen.getByLabelText("Logradouro (opcional)")).toHaveValue(
        "Avenida Atual",
      ),
    );

    resolveFirst(
      new Response(
        JSON.stringify({
          logradouro: "Rua Antiga",
          bairro: "Centro",
          cidade: "Olinda",
        }),
      ),
    );
    await Promise.resolve();

    expect(screen.getByLabelText("Logradouro (opcional)")).toHaveValue(
      "Avenida Atual",
    );
    expect(screen.getByLabelText("Endereço (opcional)")).toHaveValue("");
  });

  it("preserva dados manuais quando o CEP não é encontrado", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ mensagem: "CEP não encontrado." }), {
        status: 404,
      }),
    );
    const browserUser = userEvent.setup();
    const person = employee();

    render(
      <QueryProvider>
        <FuncionarioDialog
          mode={{ type: "EDITAR_PESSOA", funcionario: person }}
          references={references}
          onClose={vi.fn()}
        />
      </QueryProvider>,
    );

    const logradouro = screen.getByLabelText("Logradouro (opcional)");
    fireEvent.change(logradouro, { target: { value: "Rua manual" } });
    const cep = screen.getByLabelText(/^CEP/);
    await browserUser.clear(cep);
    await browserUser.type(cep, "00000000");

    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(
        "CEP não encontrado.",
      ),
    );
    expect(logradouro).toHaveValue("Rua manual");
  });
});
it("mantém a ficha montada e foca o primeiro campo inválido", async () => {
  renderPage();
  await userEvent.click(
    screen.getByRole("button", { name: "Novo funcionário" }),
  );
  const nome = screen.getByLabelText(/^Nome/);
  await userEvent.type(nome, "Ana");
  await userEvent.click(screen.getByRole("button", { name: "Vínculo" }));
  expect(screen.getByRole("heading", { name: "Vínculo" })).toHaveFocus();
  await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
  expect(nome).toHaveValue("Ana");
  expect(screen.getByLabelText(/^CPF/)).toHaveFocus();
  expect(screen.getByText(/Informe um CPF com 11 dígitos/)).toBeVisible();
});

it("corrige a data obrigatória, preserva as máscaras e envia uma única vez", async () => {
  const user = userEvent.setup();
  vi.spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(JSON.stringify({ cidade: "Recife" })),
  );
  const create = vi
    .mocked(createFuncionarioAction)
    .mockResolvedValue({
      status: "SUCESSO",
      mensagem: "Funcionário admitido com sucesso.",
    });
  renderPage();
  await user.click(screen.getByRole("button", { name: "Novo funcionário" }));
  await user.type(screen.getByLabelText(/^Nome/), "Pessoa Exemplo");
  await user.type(screen.getByLabelText(/^CPF/), "12345678901");
  await user.type(screen.getByLabelText(/^CEP/), "50000000");
  await user.type(screen.getByLabelText(/^Código do vínculo/), "SINT-123");
  const save = screen.getByRole("button", { name: "Salvar" });
  await user.click(save);
  expect(
    screen.getByRole("button", { name: "Data de nascimento" }),
  ).toHaveFocus();
  expect(create).not.toHaveBeenCalled();
  for (const name of ["Data de nascimento", "Data de admissão"]) {
    await user.click(screen.getByRole("button", { name }));
    await user.click(screen.getByRole("grid").querySelectorAll("button")[12]!);
  }
  await user.dblClick(save);
  await waitFor(() => expect(create).toHaveBeenCalledOnce());
  const data = create.mock.calls[0]![1];
  expect(data.get("nome")).toBe("Pessoa Exemplo");
  expect(data.get("cpf")).toBe("123.456.789-01");
  expect(data.get("codigo")).toBe("SINT-123");
  expect(data.get("dataAdmissao")).toBeTruthy();
}, 15000);
