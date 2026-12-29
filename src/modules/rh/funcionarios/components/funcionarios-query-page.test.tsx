import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { FuncionariosQueryPage } from "./funcionarios-query-page";
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("./funcionarios-page-content", () => ({
  FuncionariosPageContent: () => <p>Lista disponível</p>,
}));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
function abrir(status: number) {
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({ mensagem: "Falha de consulta" }, { status }),
    )
    .mockResolvedValue(Response.json({}));
  vi.stubGlobal("fetch", fetchMock);
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <FuncionariosQueryPage />
    </QueryClientProvider>,
  );
  return fetchMock;
}
it("explica a recusa 403 sem indicar nova tentativa", async () => {
  abrir(403);
  expect(
    await screen.findByRole("heading", { name: "Acesso negado" }),
  ).toBeVisible();
  expect(
    screen.getByRole("link", { name: "Voltar ao início" }),
  ).toHaveAttribute("href", "/");
  expect(screen.queryByText("Tentar novamente")).toBeNull();
});
it("distingue sessão expirada de falta de permissão", async () => {
  abrir(401);
  expect(
    await screen.findByRole("link", { name: "Entrar novamente" }),
  ).toHaveAttribute("href", "/login");
  expect(screen.queryByText("Acesso negado")).toBeNull();
});
it("permite repetir uma consulta com falha temporária", async () => {
  const fetchMock = abrir(503);
  fireEvent.click(
    await screen.findByRole("button", { name: "Tentar novamente" }),
  );
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  expect(await screen.findByText("Lista disponível")).toBeVisible();
});
