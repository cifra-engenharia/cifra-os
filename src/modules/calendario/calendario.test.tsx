import {
  waitFor,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { QueryProvider } from "@/core/query/query-provider";
import { Calendario } from "./calendario";

vi.mock("next/navigation", () => ({
  useSearchParams: () =>
    new URLSearchParams(window.location.search || "mes=2026-12"),
}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
  vi.unstubAllGlobals();
});

it.each(["google=ok", "google=erro", "evento=abc"])(
  "abre o modal de %s uma vez e não o repete ao recarregar",
  async (parametro) => {
    window.history.replaceState(
      null,
      "",
      `/calendario?mes=2026-12&${parametro}#dias`,
    );
    const fetchMock = vi.fn(async () =>
      Response.json({
        grants: [],
        aniversarios: false,
        eventos: [],
        google: { conta: "teste@example.org", erro: null },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const abrir = () =>
      render(
        <QueryProvider>
          <Calendario />
        </QueryProvider>,
      );
    const pagina = abrir();
    const dialog = await screen.findByRole("dialog");
    if (parametro === "google=erro")
      expect(dialog).toHaveTextContent("Não foi possível autorizar");
    if (parametro === "google=ok") {
      expect(dialog).not.toHaveTextContent("Sincronizar agora");
      expect(dialog).not.toHaveTextContent("Todos os eventos futuros");
    }
    expect(location.search + location.hash).toBe("?mes=2026-12#dias");
    pagina.unmount();
    abrir();
    await screen.findByRole("button", { name: "Google Agenda" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  },
);

it.each(["Mês", "Lista"])(
  "preserva comandos e oculta eventos anteriores ao trocar de mês em %s",
  async (modo) => {
    const resposta = (titulo: string, inicio: string) =>
      Response.json({
        grants: ["*"],
        aniversarios: false,
        google: null,
        eventos: [
          {
            titulo,
            inicio,
            fim: inicio,
            categoria: "Reunião",
            diaInteiro: true,
          },
        ],
      });
    const janeiro = Promise.withResolvers<Response>();
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(resposta("Natal", "2026-12-25T00:00"))
        .mockReturnValueOnce(janeiro.promise),
    );
    render(
      <QueryProvider>
        <Calendario />
      </QueryProvider>,
    );
    const proximo = await screen.findByRole("button", { name: "Próximo mês" });
    fireEvent.click(screen.getByRole("button", { name: modo }));
    const criar = screen.getByRole("button", { name: "Novo evento" });
    expect(screen.getAllByTitle("Natal").length).toBeGreaterThan(0);
    fireEvent.click(proximo);
    expect(proximo).toBeInTheDocument();
    expect(criar).toBeInTheDocument();
    expect(screen.getByText(/janeiro de 2027/i)).toBeVisible();
    expect(screen.queryByTitle("Natal")).toBeNull();
    expect(
      screen.getAllByRole("status", { name: "Carregando dias" }).length,
    ).toBeGreaterThan(0);
    janeiro.resolve(resposta("Ano Novo", "2027-01-01T00:00"));
    await screen.findAllByTitle("Ano Novo");
    expect(screen.queryByRole("status")).toBeNull();
  },
);

it.each(["Mês", "Lista"])(
  "abre o aniversário em %s sem permitir edição",
  async (modo) => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        Response.json(
          url.includes("aniversariantes")
            ? [{ nome: "Ana Lima", dia: 10, mes: 12, fotoId: null }]
            : { grants: ["*"], aniversarios: true, google: null, eventos: [] },
        ),
      ),
    );
    render(
      <QueryProvider>
        <Calendario />
      </QueryProvider>,
    );
    fireEvent.click(await screen.findByRole("button", { name: modo }));
    const itens = await screen.findAllByTitle("Ana Lima");
    const item = itens[itens.length - 1];
    expect(item).toBeEnabled();
    fireEvent.click(item);
    const modal = await screen.findByRole("dialog");
    expect(modal).toHaveTextContent("Ana Lima");
    expect(modal).toHaveTextContent("10 de dezembro");
    expect(modal).not.toHaveTextContent("Editar evento");
    fireEvent.click(screen.getByRole("button", { name: "Fechar" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  },
);

it("salva somente o evento escolhido e confere uma cópia ao abrir os detalhes", async () => {
  window.history.replaceState(null, "", "/calendario?mes=2098-04&evento=abc");
  const dados = {
    grants: [],
    aniversarios: false,
    google: { conta: "teste@example.org" },
    eventos: [
      {
        id: "abc",
        titulo: "Reunião",
        categoria: "Reunião",
        todos: true,
        inicio: "2098-04-10T10:00",
        fim: "2098-04-10T11:00",
        destinado: true,
        selecionado: true,
        sincronizado: true,
        versao: 7,
      },
    ],
  };
  const chamadas: unknown[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init: RequestInit) => {
      if (!init?.body) return Response.json(dados);
      const body = JSON.parse(String(init.body));
      chamadas.push(body);
      return Response.json({ salvo: false });
    }),
  );
  render(
    <QueryProvider>
      <Calendario />
    </QueryProvider>,
  );
  const botao = await screen.findByRole("button", {
    name: "Adicionar ao Google Agenda",
  });
  expect(chamadas).toEqual([{ acao: "verificar", id: "abc" }]);
  fireEvent.click(botao);
  await screen.findByRole("button", { name: "Google Agenda" });
  expect(chamadas.at(-1)).toEqual({
    acao: "selecionar",
    id: "abc",
    valor: true,
  });
});

it.each([true, false])(
  "exibe os dados autorizados do evento de vários dias (pode editar: %s)",
  async (editar) => {
    const evento = {
      id: "abc",
      titulo: "Encontro regional",
      categoria: "Institucional",
      inicio: "2026-12-10T15:00",
      fim: "2026-12-11T17:30",
      local: "Recife",
      descricao: "Planejamento anual",
      link: "https://example.org/reuniao",
      autor: "Ana Lima",
      todos: false,
      ufs: ["PE"],
      setores: ["1"],
      pessoas: [],
      proprio: true,
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          grants: editar ? ["calendario.eventos.editar_proprios"] : [],
          aniversarios: false,
          google: null,
          eventos: [evento],
          usuarios: [],
          setores: [{ id: "1", nome: "Financeiro" }],
        }),
      ),
    );
    render(
      <QueryProvider>
        <Calendario />
      </QueryProvider>,
    );
    fireEvent.click((await screen.findAllByTitle(evento.titulo))[1]);
    const modal = await screen.findByRole("dialog");
    for (const texto of [
      evento.titulo,
      evento.descricao,
      "10/12/2026",
      "15:00",
      "11/12/2026",
      "17:30",
      "Recife",
      "Ana Lima",
    ])
      expect(modal).toHaveTextContent(texto);
    expect(modal).toHaveTextContent("Público específico");
    for (const texto of [
      "Pernambuco",
      "Financeiro",
      "Editar evento",
      "destinatários atuais",
    ]) {
      if (editar) await waitFor(() => expect(modal).toHaveTextContent(texto));
      else expect(modal).not.toHaveTextContent(texto);
    }
    expect(modal).not.toHaveTextContent("Cancelar evento");
    expect(screen.getByRole("link")).toHaveAttribute("href", evento.link);
  },
);
