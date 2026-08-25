import {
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
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { QueryProvider } from "@/core/query/query-provider";

import { VigenciaDrawer } from "./vigencia-drawer";

const fetchMock = vi.fn();
const actionMocks = vi.hoisted(() => ({
  create: vi.fn(),
  update: vi.fn(),
  inactivate: vi.fn(),
  reorder: vi.fn(),
}));

vi.mock("../vigencia.actions", () => ({
  createFaixaVigenciaAction: actionMocks.create,
  updateFaixaVigenciaAction: actionMocks.update,
  inactivateFaixaVigenciaAction: actionMocks.inactivate,
  reorderFaixasVigenciaAction: actionMocks.reorder,
}));

beforeAll(() => {
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal(
    "ResizeObserver",
    class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

afterAll(() => vi.unstubAllGlobals());
afterEach(cleanup);
beforeEach(() => fetchMock.mockReset());

function renderDrawer() {
  return render(
    <QueryProvider>
      <VigenciaDrawer />
    </QueryProvider>,
  );
}

describe("VigenciaDrawer", () => {
  it("abre em drawer lateral e apresenta as faixas na ordem recebida", async () => {
    fetchMock.mockResolvedValue(
      Response.json({
        faixas: [
          {
            id: "faixa-1",
            ordem: 1,
            diasMin: 31,
            diasMax: null,
            statusVigencia: "REGULAR",
            semaforo: "VERDE",
            ativo: true,
            versao: 1,
          },
          {
            id: "faixa-2",
            ordem: 2,
            diasMin: 0,
            diasMax: 30,
            statusVigencia: "A_VENCER",
            semaforo: "AMARELO",
            ativo: false,
            versao: 3,
          },
        ],
        configuracao: { status: "VALIDA", problemas: [] },
        canEdit: false,
      }),
    );
    const browserUser = userEvent.setup();
    renderDrawer();

    await browserUser.click(
      screen.getByRole("button", { name: "Configuração de vigência" }),
    );

    const drawer = screen.getByRole("dialog");
    expect(drawer).toHaveClass("inset-y-2", "right-2", "rounded-2xl");
    expect(
      await screen.findByRole("heading", { name: "Configuração de vigência" }),
    ).toBeInTheDocument();
    expect(await screen.findByText("31 dias ou mais")).toBeInTheDocument();
    expect(screen.getByText("0 a 30 dias")).toBeInTheDocument();
    expect(screen.getByText("Regular")).toBeInTheDocument();
    expect(screen.getByText("A vencer")).toBeInTheDocument();
    expect(screen.getByText("Verde")).toBeInTheDocument();
    expect(screen.getByText("Amarelo")).toBeInTheDocument();
    expect(screen.getByText("Faixas inativas")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Alterações nestas faixas afetam a classificação de vigência dos contratos.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Nova faixa" }),
    ).not.toBeInTheDocument();
  });

  it("oferece criação, edição, reordenação e inativação somente ao editor", async () => {
    fetchMock.mockResolvedValue(
      Response.json({
        faixas: [
          {
            id: "11111111-1111-4111-8111-111111111111",
            ordem: 1,
            diasMin: 0,
            diasMax: 30,
            statusVigencia: "A_VENCER",
            semaforo: "AMARELO",
            ativo: true,
            versao: 2,
          },
          {
            id: "22222222-2222-4222-8222-222222222222",
            ordem: 2,
            diasMin: 31,
            diasMax: null,
            statusVigencia: "REGULAR",
            semaforo: "VERDE",
            ativo: true,
            versao: 1,
          },
        ],
        configuracao: { status: "VALIDA", problemas: [] },
        canEdit: true,
      }),
    );
    const browserUser = userEvent.setup();
    renderDrawer();

    await browserUser.click(
      screen.getByRole("button", { name: "Configuração de vigência" }),
    );

    expect(
      await screen.findByRole("button", { name: "Nova faixa" }),
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole("button", { name: /Editar faixa/ }),
    ).toHaveLength(2);
    expect(
      screen.getAllByRole("button", { name: /Inativar faixa/ }),
    ).toHaveLength(2);
    expect(
      screen.getByRole("button", { name: "Mover faixa 2 para cima" }),
    ).toBeInTheDocument();

    await browserUser.click(screen.getByRole("button", { name: "Nova faixa" }));
    expect(
      screen.getByRole("heading", { name: "Nova faixa de vigência" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Dias mínimos")).toBeInTheDocument();
    expect(screen.getByLabelText("Dias máximos")).toBeInTheDocument();
    expect(screen.getByLabelText("Status de vigência")).toBeInTheDocument();
    expect(screen.getByLabelText("Semáforo")).toBeInTheDocument();

    const intervalHelp = screen.getByRole("button", {
      name: "Como configurar os intervalos",
    });
    await browserUser.hover(intervalHelp);
    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      "As faixas precisam cobrir todos os dias sem lacunas.",
    );
    expect(screen.getByRole("tooltip")).toHaveTextContent(
      "A primeira começa em 0 e a última fica sem limite máximo.",
    );
    expect(intervalHelp).toHaveAttribute(
      "aria-describedby",
      screen.getByRole("tooltip").id,
    );

    fireEvent.pointerLeave(intervalHelp);
    await waitFor(() =>
      expect(screen.queryByRole("tooltip")).not.toBeInTheDocument(),
    );
    intervalHelp.focus();
    expect(await screen.findByRole("tooltip")).toBeInTheDocument();
  });

  it("trata a ausência de faixa ativa como configuração necessária", async () => {
    fetchMock.mockResolvedValue(
      Response.json({
        faixas: [],
        configuracao: { status: "VAZIA", problemas: [] },
        canEdit: false,
      }),
    );
    const browserUser = userEvent.setup();
    renderDrawer();

    await browserUser.click(
      screen.getByRole("button", { name: "Configuração de vigência" }),
    );

    expect(
      await screen.findByRole("heading", { name: "Configuração necessária" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Nenhuma faixa ativa foi configurada. A criação de Contratos permanece indisponível.",
      ),
    ).toBeInTheDocument();
  });

  it("expõe os problemas quando o conjunto retornado está inválido", async () => {
    fetchMock.mockResolvedValue(
      Response.json({
        faixas: [],
        configuracao: {
          status: "INVALIDA",
          problemas: [
            "As faixas ativas não podem possuir intervalos sobrepostos.",
          ],
        },
        canEdit: true,
      }),
    );
    const browserUser = userEvent.setup();
    renderDrawer();

    await browserUser.click(
      screen.getByRole("button", { name: "Configuração de vigência" }),
    );

    expect(
      await screen.findByRole("heading", { name: "Configuração inválida" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "As faixas ativas não podem possuir intervalos sobrepostos.",
      ),
    ).toBeInTheDocument();
  });

  it("apresenta o estado de carregamento ao abrir", async () => {
    fetchMock.mockImplementation(
      () =>
        new Promise((resolve) =>
          setTimeout(
            () =>
              resolve(
                Response.json({
                  faixas: [],
                  configuracao: { status: "VAZIA", problemas: [] },
                  canEdit: false,
                }),
              ),
            100,
          ),
        ),
    );
    const browserUser = userEvent.setup();
    renderDrawer();

    await browserUser.click(
      screen.getByRole("button", { name: "Configuração de vigência" }),
    );

    expect(
      screen.getByLabelText("Carregando faixas de vigência"),
    ).toBeInTheDocument();
  });

  it("apresenta loading e erro com opção de nova tentativa", async () => {
    fetchMock.mockImplementation(() =>
      Promise.resolve(
        Response.json(
          { mensagem: "Não foi possível carregar as faixas de vigência." },
          { status: 500 },
        ),
      ),
    );
    const browserUser = userEvent.setup();
    renderDrawer();

    await browserUser.click(
      screen.getByRole("button", { name: "Configuração de vigência" }),
    );

    expect(
      await screen.findByText(
        "Não foi possível carregar as faixas de vigência.",
        undefined,
        { timeout: 3_000 },
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Tentar novamente" }),
    ).toBeInTheDocument();
  });
});
