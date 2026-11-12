import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { EntregasPage } from "./entregas-page";
const fetchMock = vi.fn();
const item = {
  id: "10000000-0000-4000-8000-000000000001",
  status: "FALHA",
  resultado: "INCERTA",
  tentativas: 1,
  tentativasManuais: 0,
  maxTentativas: 3,
  destinatario: "teste@example.test",
  canal: "EMAIL",
  evento: "ADMIN_RECUPERADO",
  createdAt: "2026-11-10T12:00:00Z",
  pendenciaId: null,
  historico: [],
  reenvios: [],
};
beforeEach(() => {
  fetchMock
    .mockReset()
    .mockImplementation(async (url: string, init?: RequestInit) => {
      if (init?.method === "POST")
        return Response.json({ mensagem: "Falha simulada" }, { status: 500 });
      if (url.endsWith(item.id)) return Response.json(item);
      return Response.json({
        items: [item],
        pagina: 1,
        total: 21,
        totalPages: 2,
      });
    });
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
function setup() {
  render(
    <QueryClientProvider
      client={
        new QueryClient({
          defaultOptions: {
            queries: { retry: false },
            mutations: { retry: false },
          },
        })
      }
    >
      <EntregasPage />
    </QueryClientProvider>,
  );
  return userEvent.setup();
}
it("confere resultado incerto, exige confirmações e preserva solicitação após falha", async () => {
  const user = setup();
  await user.click(await screen.findByRole("button", { name: /Detalhes de/ }));
  await screen.findByRole("dialog");
  await user.click(
    screen.getByRole("button", { name: "Autorizar uma tentativa" }),
  );
  expect(
    fetchMock.mock.calls.filter(([, init]) => init?.method === "POST"),
  ).toHaveLength(0);
  await user.type(
    screen.getByLabelText(/Registro da conferência/),
    "Destinatário consultado",
  );
  await user.click(screen.getByRole("checkbox", { name: /Aceito o risco/ }));
  await user.click(screen.getByRole("checkbox", { name: /Confirmo o envio/ }));
  let finish!: (value: Response) => void;
  fetchMock.mockImplementationOnce(
    () =>
      new Promise<Response>((resolve) => {
        finish = resolve;
      }),
  );
  await user.click(
    screen.getByRole("button", { name: "Autorizar uma tentativa" }),
  );
  const pending = screen.getByRole("button", { name: "Solicitando…" });
  expect(pending).toBeDisabled();
  await user.click(pending);
  expect(
    fetchMock.mock.calls.filter(([, init]) => init?.method === "POST"),
  ).toHaveLength(1);
  finish(Response.json({ mensagem: "Falha simulada" }, { status: 500 }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Falha simulada");
  await user.click(screen.getByRole("button", { name: "Repetir solicitação" }));
  await waitFor(() =>
    expect(
      fetchMock.mock.calls.filter(([, init]) => init?.method === "POST"),
    ).toHaveLength(2),
  );
  const calls = fetchMock.mock.calls.filter(
    ([, init]) => init?.method === "POST",
  );
  expect(calls[0][1].body).toBe(calls[1][1].body);
});
it("filtra e pagina com filtros preservados", async () => {
  const user = setup();
  await screen.findByText("teste@example.test");
  await user.type(screen.getByLabelText("Destinatário"), "teste");
  await user.click(screen.getByRole("button", { name: "Filtrar" }));
  await waitFor(() =>
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("destinatario=teste"),
      expect.anything(),
    ),
  );
  await user.click(screen.getByRole("button", { name: "Próxima" }));
  await waitFor(() =>
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/pagina=2.*destinatario=teste/),
      expect.anything(),
    ),
  );
});
it("invalida a conferência quando outra tentativa aparece no detalhe", async () => {
  const user = setup();
  await user.click(await screen.findByRole("button", { name: /Detalhes de/ }));
  await screen.findByRole("dialog");
  await user.type(
    screen.getByLabelText(/Registro da conferência/),
    "Conferida tentativa 1",
  );
  await user.click(screen.getByRole("checkbox", { name: /Aceito o risco/ }));
  await user.click(screen.getByRole("checkbox", { name: /Confirmo o envio/ }));
  fetchMock.mockImplementation(async (url: string) =>
    url.endsWith(item.id)
      ? Response.json({ ...item, tentativas: 2 })
      : Response.json({ items: [item], pagina: 1, total: 1, totalPages: 1 }),
  );
  await user.click(screen.getByRole("button", { name: "Atualizar detalhes" }));
  await waitFor(() =>
    expect(
      screen.getByRole("checkbox", { name: /Confirmo o envio/ }),
    ).not.toBeChecked(),
  );
  expect(screen.getByLabelText(/Registro da conferência/)).toHaveValue("");
  await user.click(
    screen.getByRole("button", { name: "Autorizar uma tentativa" }),
  );
  expect(
    fetchMock.mock.calls.filter(([, init]) => init?.method === "POST"),
  ).toHaveLength(0);
});
