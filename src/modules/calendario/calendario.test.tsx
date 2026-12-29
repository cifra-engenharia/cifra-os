import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  waitFor,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { QueryProvider } from "@/core/query/query-provider";
import { Calendario } from "./calendario";

vi.mock("next/navigation", () => ({
  useSearchParams: () =>
    new URLSearchParams(window.location.search || "mes=2026-12"),
}));
beforeEach(() => {
  vi.setSystemTime(new Date("2026-12-01T12:00:00Z"));
});
afterEach(() => {
  vi.useRealTimers();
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
    versao: 7,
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

async function abrirRevisao(google = false) {
  const client = new QueryClient();
  let falha = false,
    versao = 1;
  const escritas: object[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      if (init.body) {
        escritas.push(JSON.parse(String(init.body)));
        return Response.json({});
      }
      if (falha && !url.includes("publico")) throw Error("offline");
      return Response.json({
        grants: ["*"],
        aniversarios: false,
        google: google ? { conta: "teste@example.org" } : null,
        usuarios: [],
        setores: [],
        eventos: [
          {
            id: "abc",
            titulo: "Revisão " + versao,
            destinado: google,
            selecionado: false,
            versao,
            inicio: "2026-12-10T15:00",
            fim: google ? "2098-12-11T00:00" : "2026-12-11T00:00",
            categoria: "Reunião",
            todos: true,
            detalhes: true,
            ufs: [],
            pessoas: [],
            setores: [],
            descricao: "",
            local: "",
            link: "",
            diaInteiro: false,
          },
        ],
      });
    }),
  );
  render(
    <QueryClientProvider client={client}>
      <Calendario />
    </QueryClientProvider>,
  );
  const itens = await screen.findAllByTitle("Revisão 1");
  return {
    itens,
    escritas,
    atualizar: async (offline = false) => {
      falha = offline;
      versao = 2;
      await client.refetchQueries({ queryKey: ["calendario"] });
    },
  };
}
it("não ocupa o dia do fim à meia-noite", async () => {
  expect((await abrirRevisao()).itens).toHaveLength(2);
});
it("exige nova conferência antes de enviar a revisão atual", async () => {
  const { itens, escritas, atualizar } = await abrirRevisao(true);
  fireEvent.click(itens[0]);
  await screen.findByText("Adicionar ao Google Agenda");
  await atualizar();
  const conferir = await screen.findByText("Conferi as alterações");
  expect(screen.queryByText("Adicionar ao Google Agenda")).toBeNull();
  expect(escritas).toHaveLength(0);
  fireEvent.click(conferir);
  fireEvent.click(await screen.findByText("Adicionar ao Google Agenda"));
  expect(escritas).toEqual([
    { acao: "selecionar", id: "abc", versao: 2, valor: true },
  ]);
});
it("bloqueia confirmação de cancelamento após nova revisão", async () => {
  const { itens, escritas, atualizar } = await abrirRevisao();
  fireEvent.click(itens[0]);
  fireEvent.click(await screen.findByText("Cancelar evento"));
  await atualizar();
  await screen.findAllByTitle("Revisão 2");
  const confirmar = screen.queryByText("Cancelar evento");
  if (confirmar) fireEvent.click(confirmar);
  expect(escritas).toEqual([]);
  expect(screen.getByRole("dialog")).toHaveTextContent(/mudou/);
});
it.each([true, false])(
  "preserva rascunho após erro e recuperação, edição %s",
  async (editar) => {
    const { itens, escritas, atualizar } = await abrirRevisao();
    if (editar) fireEvent.click(itens[0]);
    fireEvent.click(
      await screen.findByText(editar ? "Editar evento" : "Novo evento"),
    );
    fireEvent.change(await screen.findByLabelText(/Título/), {
      target: { value: "Rascunho" },
    });
    fireEvent.change(screen.getByLabelText("Descrição"), {
      target: { value: "Conteúdo" },
    });
    fireEvent.click(
      screen.getByRole("checkbox", {
        name: "Enviar detalhes ao Google Agenda",
      }),
    );
    const dialog = screen.getByRole("dialog");
    const valores = ["2026-12-20", "13:15", "2026-12-21", "14:30"];
    dialog
      .querySelectorAll("input[type=date],input[type=time]")
      .forEach((input, i) =>
        fireEvent.change(input, { target: { value: valores[i] } }),
      );
    await atualizar(true);
    await screen.findByRole("alert");
    expect(screen.getByDisplayValue("Rascunho")).toBeVisible();
    fireEvent.click(screen.getByText("Tentar novamente"));
    await atualizar();
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    fireEvent.click(
      screen.getByText(editar ? "Salvar alterações" : "Publicar evento"),
    );
    expect(escritas).toEqual([
      expect.objectContaining({
        titulo: "Rascunho",
        descricao: "Conteúdo",
        inicio: "2026-12-20T13:15",
        fim: "2026-12-21T14:30",
        todos: true,
        detalhes: false,
        ...(editar ? { versao: 1 } : {}),
      }),
    ]);
  },
);

it("prioriza o horário e o assunto antes de dois aniversários do mesmo dia", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) =>
      Response.json(
        url.includes("aniversariantes")
          ? ["Ana", "Bia"].map((nome) => ({
              nome,
              dia: 1,
              mes: 12,
              fotoId: null,
            }))
          : {
              grants: [],
              aniversarios: true,
              google: null,
              eventos: [
                {
                  titulo: "Pauta",
                  categoria: "Reunião",
                  inicio: "2026-12-01T14:00",
                  fim: "2026-12-01T15:00",
                },
              ],
            },
      ),
    ),
  );
  render(
    <QueryProvider>
      <Calendario />
    </QueryProvider>,
  );
  const reuniao = (await screen.findAllByTitle("Pauta")).at(-1)!;
  expect(reuniao).toHaveTextContent("14:00");
  for (const nome of ["Ana", "Bia"]) {
    expect(reuniao).toAppearBefore(screen.getAllByTitle(nome).at(-1)!);
  }
});

it("separa anteriores, mantém eventos em andamento e reinicia em Hoje", async () => {
  vi.setSystemTime(new Date("2026-12-15T12:00:00Z"));
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) =>
      Response.json({
        grants: [],
        aniversarios: false,
        google: null,
        eventos: url.endsWith("2026-12")
          ? [
              {
                titulo: "Encerrado",
                categoria: "Reunião",
                inicio: "2026-12-14T15:00",
                fim: "2026-12-15T00:00",
              },
              {
                titulo: "Plantão",
                categoria: "Reunião",
                inicio: "2026-12-14T16:00",
                fim: "2026-12-15T12:00",
              },
            ]
          : [],
      }),
    ),
  );
  render(
    <QueryProvider>
      <Calendario />
    </QueryProvider>,
  );
  fireEvent.click(await screen.findByRole("button", { name: "Lista" }));
  expect(screen.queryByTitle("Encerrado")).toBeNull();
  expect(screen.getByTitle("Plantão")).toBeVisible();
  expect(
    screen.getByText("Nenhum evento nos próximos dias deste mês."),
  ).toBeVisible();
  fireEvent.click(
    screen.getByRole("button", { name: "Ver eventos anteriores" }),
  );
  expect(screen.getByTitle("Encerrado")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Hoje" }));
  expect(screen.queryByTitle("Encerrado")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Próximo mês" }));
  expect(await screen.findByText("Nenhum evento neste mês.")).toBeVisible();
  expect(screen.queryByText("Ver eventos anteriores")).toBeNull();
});

it("permite consultar o histórico mesmo sem compromissos a partir de hoje", async () => {
  vi.setSystemTime(new Date("2026-12-29T12:00:00Z"));
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      Response.json({
        grants: [],
        aniversarios: false,
        google: null,
        eventos: [
          {
            titulo: "Encontro",
            categoria: "Reunião",
            inicio: "2026-12-01T14:00",
            fim: "2026-12-01T15:00",
          },
        ],
      }),
    ),
  );
  render(
    <QueryProvider>
      <Calendario />
    </QueryProvider>,
  );
  fireEvent.click(await screen.findByRole("button", { name: "Lista" }));
  expect(screen.getByText("Nenhum compromisso para hoje.")).toBeVisible();
  expect(screen.queryByTitle("Encontro")).toBeNull();
  fireEvent.click(
    screen.getByRole("button", { name: "Ver eventos anteriores" }),
  );
  expect(screen.getByTitle("Encontro")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Filtros" }));
  fireEvent.click(screen.getByRole("checkbox", { name: "Reunião" }));
  fireEvent.click(screen.getByRole("button", { name: "Aplicar filtros" }));
  expect(screen.queryByTitle("Encontro")).toBeNull();
  expect(screen.queryByText("Ver eventos anteriores")).toBeNull();
});
