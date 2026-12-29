import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  params: new URLSearchParams(),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push }),
  useSearchParams: () => mocks.params,
}));
vi.mock("@/components/ui/toast", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));
import { NotificacoesPage } from "./notificacoes-page";
import { NotificacaoBell } from "./notificacao-bell";
let total = 21;
let status = "NOVA",
  failure = false,
  empty = false;
const fetchMock = vi.fn();
beforeEach(() => {
  total = 21;
  vi.clearAllMocks();
  status = "NOVA";
  failure = empty = false;
  mocks.params = new URLSearchParams();
  fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
    if (failure)
      return Response.json({ mensagem: "Falha de teste" }, { status: 500 });
    if (init?.method === "POST") {
      status =
        JSON.parse(String(init.body)).acao === "LER" ? "LIDA" : "ARQUIVADA";
      return Response.json({ status });
    }
    if (url.endsWith("/contador"))
      return Response.json({ novas: empty ? 0 : status === "NOVA" ? 1 : 0 });
    return Response.json({
      items: empty
        ? []
        : [
            {
              id: "notice-1",
              titulo: "Aviso importante",
              conteudo: "Confira este aviso.",
              criticidade: "ALTA",
              status,
              createdAt: "2026-10-07T12:00:00Z",
              lidaEm: status === "NOVA" ? null : "2026-10-07T12:01:00Z",
              arquivadaEm:
                status === "ARQUIVADA" ? "2026-10-07T12:02:00Z" : null,
            },
          ],
      total: empty ? 0 : total,
      pagina: 1,
      totalPages: empty || total === 1 ? 1 : 2,
      filters: { pagina: 1 },
    });
  });
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
function setup() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <NotificacaoBell />
      <NotificacoesPage />
    </QueryClientProvider>,
  );
  return userEvent.setup();
}
it("oferece leitura, depois arquivamento e atualiza o sino", async () => {
  const user = setup();
  expect(
    await screen.findByRole("link", { name: "Notificações, 1 nova" }),
  ).toHaveAttribute("href", "/notificacoes");
  expect(await screen.findByText("Confira este aviso.")).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Arquivar Aviso importante" }),
  ).not.toBeInTheDocument();
  await user.click(
    screen.getByRole("button", { name: "Marcar como lida Aviso importante" }),
  );
  expect(
    await screen.findByRole("link", { name: "Notificações, nenhuma nova" }),
  ).toBeInTheDocument();
  await user.click(
    await screen.findByRole("button", { name: "Arquivar Aviso importante" }),
  );
  expect(await screen.findByText(/· Arquivada$/)).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: /Arquivar Aviso/ }),
  ).not.toBeInTheDocument();
  expect(fetchMock).toHaveBeenCalledWith(
    "/api/notificacoes/notice-1",
    expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ acao: "LER" }),
    }),
  );
});
it("filtra e pagina preservando parâmetros na navegação", async () => {
  mocks.params = new URLSearchParams("status=LIDA");
  const user = setup();
  await user.click(await screen.findByRole("button", { name: "Próxima" }));
  expect(mocks.push).toHaveBeenCalledWith("/notificacoes?status=LIDA&pagina=2");
  await user.click(screen.getByRole("combobox", { name: "Status" }));
  await user.click(screen.getByRole("option", { name: "Arquivadas" }));
  await user.click(screen.getByRole("button", { name: "Filtrar" }));
  expect(mocks.push).toHaveBeenCalledWith("/notificacoes?status=ARQUIVADA");
});
it("exibe estado vazio sem dados fictícios", async () => {
  empty = true;
  setup();
  expect(
    await screen.findByText("Nenhuma notificação encontrada."),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("navigation", { name: "Paginação de notificações" }),
  ).toBeNull();
  expect(screen.queryByText("Aviso importante")).not.toBeInTheDocument();
});
it("exibe falha e permite tentar novamente; sino não inventa contador", async () => {
  failure = true;
  const user = setup();
  expect(await screen.findByRole("alert")).toHaveTextContent("Falha de teste");
  expect(
    screen.getByRole("link", { name: "Notificações, contador indisponível" }),
  ).toBeInTheDocument();
  failure = false;
  await user.click(screen.getByRole("button", { name: "Tentar novamente" }));
  expect(await screen.findByText("Aviso importante")).toBeInTheDocument();
});
it("falha de mutação preserva aviso e contador", async () => {
  const user = setup();
  await screen.findByRole("button", {
    name: "Marcar como lida Aviso importante",
  });
  failure = true;
  await user.click(
    screen.getByRole("button", { name: "Marcar como lida Aviso importante" }),
  );
  await waitFor(() =>
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/notificacoes/notice-1",
      expect.objectContaining({ method: "POST" }),
    ),
  );
  expect(
    screen.getByRole("button", { name: "Marcar como lida Aviso importante" }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("link", { name: "Notificações, 1 nova" }),
  ).toBeInTheDocument();
});

it("mantém Arquivar sem paginação para um único aviso lido", async () => {
  total = 1;
  status = "LIDA";
  setup();
  expect(
    await screen.findByRole("button", { name: "Arquivar Aviso importante" }),
  ).toBeVisible();
  expect(
    screen.queryByRole("navigation", { name: "Paginação de notificações" }),
  ).toBeNull();
});
