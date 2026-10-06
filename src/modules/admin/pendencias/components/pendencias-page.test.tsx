import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  params: new URLSearchParams("status=ABERTA"),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push }),
  useSearchParams: () => mocks.params,
}));
import { PendenciasPage } from "./pendencias-page";
const item = {
  id: "6a2b463e-c533-4d6a-bd07-028ff072ec2f",
  modulo: "ADMIN",
  tipo: "FALHA",
  origem: "AUTH",
  status: "ABERTA",
  prioridade: "ALTA",
  descricao: "Conferir cadastro",
  responsavelId: null,
  anteriorId: null,
  seguinteId: null,
  descricaoResolucao: null,
  contadorRecorrencia: 1,
  versao: 1,
  primeiraOcorrenciaEm: null,
  ultimaOcorrenciaEm: null,
  createdAt: "2026-10-02T12:00:00Z",
  historico: [],
  responsavel: null,
};
let resolver = false;
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const fetchMock = vi.fn();
beforeEach(() => {
  vi.clearAllMocks();
  resolver = false;
  fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
    if (init?.method === "POST")
      return Response.json({ id: item.id, versao: 2 });
    if (url.endsWith("/responsaveis")) return Response.json([]);
    if (url.includes(item.id)) return Response.json(item);
    return Response.json({
      items: [item],
      total: 1,
      pagina: 1,
      totalPages: 1,
      filters: { status: "ABERTA", pagina: 1 },
      references: { modulos: ["ADMIN"], responsaveis: [] },
      capabilities: { resolver },
    });
  });
  vi.stubGlobal("fetch", fetchMock);
});
function setup() {
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <PendenciasPage />
    </QueryClientProvider>,
  );
  return userEvent.setup();
}
it("consulta detalhes sem oferecer ações a quem só visualiza", async () => {
  const user = setup();
  await user.click(await screen.findByRole("button", { name: "Detalhes" }));
  expect(
    await screen.findByRole("heading", { name: "Histórico" }),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Resolver pendência" }),
  ).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Fechar detalhes" }));
  expect(mocks.push).not.toHaveBeenCalled();
  expect(screen.getByText("Conferir cadastro")).toBeInTheDocument();
});
it("permite resolver sem texto e envia a versão atual", async () => {
  resolver = true;
  const user = setup();
  await user.click(await screen.findByRole("button", { name: "Detalhes" }));
  await user.click(
    await screen.findByRole("button", { name: "Resolver pendência" }),
  );
  await waitFor(() =>
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining(item.id),
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          acao: "RESOLUCAO",
          descricaoResolucao: null,
          versao: 1,
        }),
      }),
    ),
  );
});
it("envia filtros sem perder seleção de status", async () => {
  const user = setup();
  await user.click(await screen.findByRole("button", { name: "Filtrar" }));
  expect(mocks.push).toHaveBeenCalledWith(
    "/administracao/pendencias?status=ABERTA",
  );
});

it("mantém o comentário digitado ao receber conflito de versão", async () => {
  resolver = true;
  const user = setup();
  await user.click(await screen.findByRole("button", { name: "Detalhes" }));
  const field = await screen.findByRole("textbox", { name: "Comentário" });
  await user.type(field, "Conferência em andamento.");
  fetchMock.mockImplementationOnce(async () =>
    Response.json(
      { mensagem: "A pendência foi alterada. Atualize os detalhes." },
      { status: 409 },
    ),
  );
  await user.click(
    screen.getByRole("button", { name: "Registrar comentário" }),
  );
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Atualize os detalhes",
  );
  expect(field).toHaveValue("Conferência em andamento.");
});

it("fecha pelo teclado e devolve o foco ao botão de detalhes", async () => {
  const user = setup();
  const trigger = await screen.findByRole("button", { name: "Detalhes" });
  trigger.focus();
  await user.keyboard("{Enter}");
  await screen.findByRole("heading", { name: "Histórico" });
  await user.keyboard("{Escape}");
  await waitFor(() => expect(trigger).toHaveFocus());
});

it("informa falha da consulta e permite tentar novamente", async () => {
  fetchMock.mockResolvedValue(
    Response.json({ mensagem: "Consulta indisponível." }, { status: 500 }),
  );
  setup();
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Consulta indisponível.",
  );
  expect(
    screen.getByRole("button", { name: "Tentar novamente" }),
  ).toBeInTheDocument();
});
