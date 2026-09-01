import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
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

const { actionState, queryClientInvalidate, routerPush, toastError, toastSuccess } =
  vi.hoisted(() => ({
    actionState: {
      current: { status: "INICIAL" } as ContratoActionState,
    },
    queryClientInvalidate: vi.fn(),
    routerPush: vi.fn(),
    toastError: vi.fn(),
    toastSuccess: vi.fn(),
  }));

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    useActionState: () => [actionState.current, vi.fn()],
  };
});
vi.mock("../contratos.actions", () => ({ createContratoAction: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: routerPush }),
}));
vi.mock("@/components/ui/toast", () => ({
  toast: { success: toastSuccess, error: toastError },
}));
vi.mock("@tanstack/react-query", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-query")>();
  return {
    ...actual,
    useQueryClient: () => ({ invalidateQueries: queryClientInvalidate }),
  };
});
vi.mock("../../vigencia/components/vigencia-drawer", () => ({
  VigenciaDrawer: () => <button>Configuração de vigência</button>,
}));
import { ContratoCreateContent } from "./contrato-create-content";
import type { ContratoActionState } from "../contratos.action-state";
import type { ContratoCreationData } from "../contratos.queries";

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

beforeEach(() => {
  actionState.current = { status: "INICIAL" };
  vi.clearAllMocks();
});

afterEach(cleanup);

const references = {
  estados: [{ id: "estado", uf: "PE", nome: "Pernambuco" }],
  clientes: [{ id: "cliente", nome: "Compesa" }],
  gestores: [{ id: "gestor", nome: "Maria Gestora" }],
  diretores: [{ id: "diretor", nome: "João Diretor" }],
};
const data = (
  status: "VAZIA" | "INVALIDA" | "VALIDA",
  canConfigureVigencia = false,
): ContratoCreationData => ({
  references,
  vigenciaConfiguration: {
    status,
    problemas:
      status === "INVALIDA"
        ? ["Faltou cobrir o intervalo de 16 a 19 dias."]
        : [],
  },
  canConfigureVigencia,
});

describe("ContratoCreateContent", () => {
  it("apresenta sucesso uma vez e navega para a listagem após criar", async () => {
    const { rerender } = render(<ContratoCreateContent {...data("VALIDA")} />);

    actionState.current = {
      status: "SUCESSO",
      mensagem: "Contrato criado com sucesso.",
      contratoId: "contrato-id",
    };
    rerender(<ContratoCreateContent {...data("VALIDA")} />);

    await waitFor(() => {
      expect(toastSuccess).toHaveBeenCalledOnce();
      expect(toastSuccess).toHaveBeenCalledWith("Contrato criado com sucesso.");
      expect(queryClientInvalidate).toHaveBeenCalledWith({
        queryKey: ["licitacoes", "contratos"],
      });
      expect(routerPush).toHaveBeenCalledWith("/licitacoes/contratos");
    });
  });

  it("mantém o formulário e apresenta o erro quando a criação falha", async () => {
    const { rerender } = render(<ContratoCreateContent {...data("VALIDA")} />);

    actionState.current = {
      status: "ERRO",
      mensagem: "Não foi possível criar o contrato.",
    };
    rerender(<ContratoCreateContent {...data("VALIDA")} />);

    await waitFor(() => {
      expect(toastError).toHaveBeenCalledWith(
        "Não foi possível criar o contrato.",
      );
    });
    expect(routerPush).not.toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: "Salvar contrato" }),
    ).toBeInTheDocument();
  });

  it("apresenta o formulário completo quando a configuração é válida", () => {
    const { container } = render(<ContratoCreateContent {...data("VALIDA")} />);
    expect(
      screen.getByRole("heading", { level: 1, name: "Novo contrato" }),
    ).toBeInTheDocument();
    for (const section of [
      "Identificação",
      "Responsáveis",
      "Prazos e vigência",
      "Informações financeiras",
      "Garantia",
      "Outras informações",
    ])
      expect(
        screen.getByRole("heading", { name: section }),
      ).toBeInTheDocument();
    expect(screen.getByLabelText("Nome fantasia")).toBeRequired();
    expect(
      screen.getByText("Campos marcados com * são obrigatórios."),
    ).toBeInTheDocument();
    for (const label of [
      "Código",
      "Nome fantasia",
      "Contrato formal",
      "Cliente",
      "Estado",
      "Situação",
      "Gestor",
      "Diretor",
      "Data de início",
      "Encerramento da execução",
      "Encerramento da vigência",
      "Valor contratual",
    ]) {
      expect(screen.getByText(label).parentElement).toHaveTextContent("*");
    }
    expect(container.querySelector('[data-slot="contrato-form"]')).toHaveClass(
      "min-w-0",
    );
    expect(container.querySelector('input[type="date"]')).toBeNull();
    expect(screen.getByRole("button", { name: "Salvar contrato" })).toHaveClass(
      "cursor-pointer",
      "disabled:cursor-not-allowed",
    );
  });

  it("organiza Cliente, Estado e Situação lado a lado com controles shadcn", async () => {
    const browserUser = userEvent.setup();
    const { container } = render(<ContratoCreateContent {...data("VALIDA")} />);

    const cliente = screen.getByRole("combobox", { name: "Cliente" });
    const estado = screen.getByRole("combobox", { name: "Estado" });
    const situacao = screen.getByRole("combobox", { name: "Situação" });
    const identificationGrid = cliente.parentElement?.parentElement;

    expect(identificationGrid).toHaveClass("lg:grid-cols-3");
    expect(estado.parentElement?.parentElement).toBe(identificationGrid);
    expect(situacao.parentElement?.parentElement).toBe(identificationGrid);
    expect(cliente).toHaveAttribute("data-slot", "select-trigger");
    expect(situacao).toHaveAttribute("data-slot", "select-trigger");
    for (const label of [
      "Gestor",
      "Diretor",
      "Renovável",
      "Reajuste disponível",
      "Aditivo recomendado",
    ]) {
      const select = screen.getByRole("combobox", { name: label });
      expect(select).toHaveAttribute("data-slot", "select-trigger");
      expect(select.parentElement).toHaveClass("relative");
    }
    expect(estado).not.toHaveAttribute("data-slot", "select-trigger");
    expect(estado).toHaveAttribute("aria-required", "true");

    await browserUser.click(estado);
    const search = screen.getByPlaceholderText("Buscar por UF ou nome...");
    await browserUser.type(search, "Pernam");
    await browserUser.click(
      screen.getByRole("option", { name: "PE — Pernambuco" }),
    );
    expect(
      container.querySelector<HTMLInputElement>('input[name="estadoId"]'),
    ).toHaveValue("estado");
  });

  it("formata e normaliza os valores monetários na criação", async () => {
    const browserUser = userEvent.setup();
    const { container } = render(<ContratoCreateContent {...data("VALIDA")} />);

    await browserUser.type(screen.getByLabelText("Valor contratual"), "123456");
    await browserUser.type(screen.getByLabelText("Saldo estimado"), "7890");

    expect(screen.getByLabelText("Valor contratual")).toHaveValue(
      "R$ 1.234,56",
    );
    expect(screen.getByLabelText("Saldo estimado")).toHaveValue("R$ 78,90");
    expect(screen.getByLabelText("Valor da garantia")).toHaveValue("");
    expect(
      container.querySelector<HTMLInputElement>(
        'input[name="valorContratual"]',
      ),
    ).toHaveValue("1234.56");
    expect(
      container.querySelector<HTMLInputElement>('input[name="saldoEstimado"]'),
    ).toHaveValue("78.90");
    expect(
      container.querySelector<HTMLInputElement>('input[name="valorGarantia"]'),
    ).toHaveValue("");
  });

  it("direciona quem pode configurar para o drawer de vigência", () => {
    render(<ContratoCreateContent {...data("VAZIA", true)} />);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "A criação de Contratos fica bloqueada",
    );
    expect(
      screen.getByRole("button", { name: "Configuração de vigência" }),
    ).toBeInTheDocument();
  });

  it("bloqueia informativamente quem não pode configurar", () => {
    render(<ContratoCreateContent {...data("INVALIDA", false)} />);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Procure um Gestor de Licitações",
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Faltou cobrir o intervalo de 16 a 19 dias.",
    );
    expect(
      screen.queryByRole("button", { name: "Salvar contrato" }),
    ).not.toBeInTheDocument();
  });
});
