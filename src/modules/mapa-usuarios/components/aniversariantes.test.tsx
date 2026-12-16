import {
  render,
  screen,
  within,
  cleanup,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, it, expect, vi } from "vitest";
import { QueryProvider } from "@/core/query/query-provider";
import { Aniversariantes } from "./aniversariantes";

vi.mock("@/modules/auth/incorporacao/incorporacao.client", () => ({
  useAccessContext: () => null,
}));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const pessoas = [
  "Ana",
  "João",
  "Lia",
  "Carla",
  "Pedro",
  "Yuri",
  "Luana",
  "Gil",
  "Luz",
  "Marcos",
  "Davi",
  "Leo",
].map((nome, i) => ({
  nome,
  dia: [16, 16, 18, 21, 23, 27, 30, 2, 5, 8, 11, 14][i],
  mes: 12,
  fotoId: null,
}));
const resposta = (lista: typeof pessoas) => ({
  ok: true,
  json: async () => lista,
});
function montar() {
  render(
    <QueryProvider>
      <Aniversariantes dia={16} mesAtual={12} />
    </QueryProvider>,
  );
  return userEvent.setup();
}
it("abre a lista sem esperar nem repetir a foto que já está carregando no cartão", async () => {
  const foto = vi.fn(() => new Promise<Response>(() => {}));
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) =>
      url.endsWith("/foto")
        ? foto()
        : { ok: true, json: async () => [{ ...pessoas[0], fotoId: "ana" }] },
    ),
  );
  const user = montar();
  await screen.findByText("Ana");
  await user.click(screen.getByRole("button", { name: "Ver todos" }));
  const painel = within(await screen.findByRole("dialog"));
  expect(painel.getByText("Ana")).toBeVisible();
  expect(foto).toHaveBeenCalledTimes(1);
});
it("resume cinco pessoas, lista todas, pesquisa sem acento e mantém o mês ao fechar", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => resposta(url.endsWith("=12") ? pessoas : [])),
  );
  const user = montar();
  expect(await screen.findByText("Parabéns!")).toBeVisible();
  expect(screen.getAllByRole("listitem")).toHaveLength(5);
  const abrir = screen.getByRole("button", { name: "Ver todos" });
  await user.click(abrir);
  const painel = within(await screen.findByRole("dialog"));
  expect(painel.getAllByRole("listitem")).toHaveLength(12);
  expect(painel.getByText("Já celebrados")).toBeVisible();
  await user.type(painel.getByRole("searchbox"), "joao");
  expect(painel.getAllByRole("listitem")).toHaveLength(1);
  await user.click(painel.getByLabelText("Próximo mês"));
  expect(
    await painel.findByText("Nenhum aniversariante em janeiro."),
  ).toBeVisible();
  expect(painel.getByRole("searchbox")).toHaveValue("");
  await user.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(screen.getByText("Nenhum aniversariante em janeiro.")).toBeVisible();
  await user.click(screen.getByText("Voltar ao mês atual"));
  expect(await screen.findByText("Parabéns!")).toBeVisible();
}, 20000);
it("ignora resposta atrasada ao mudar de mês e sinaliza mais de cinco hoje", async () => {
  const atrasada = Promise.withResolvers<ReturnType<typeof resposta>>();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) =>
      url.endsWith("=1")
        ? atrasada.promise
        : resposta(pessoas.map((p) => ({ ...p, dia: 16 }))),
    ),
  );
  const user = montar();
  await screen.findByText("+7 hoje");
  await user.click(screen.getByLabelText("Próximo mês"));
  await user.click(screen.getByLabelText("Mês anterior"));
  atrasada.resolve(resposta([]));
  expect(await screen.findByText("+7 hoje")).toBeVisible();
  expect(screen.getAllByRole("listitem")).toHaveLength(5);
});
