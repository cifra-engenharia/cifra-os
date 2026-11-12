import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ConsultaAuditoriaPage } from "./consulta-page";
const mocks = vi.hoisted(() => ({ push: vi.fn(), request: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push }),
  useSearchParams: () => new URLSearchParams("acao=CRIACAO"),
}));
vi.mock("@/core/query/query-request", () => ({ requestJson: mocks.request }));
const item = {
  id: "id",
  createdAt: "2026-11-12T13:00:00Z",
  executor: "Operador fictício",
  entidade: "USUARIO",
  acao: "CRIACAO",
  resumo: null,
  criticidade: "NORMAL",
  retencao: { meses: 0, expiraEm: null, situacao: "INDEFINIDA" },
};
const list = {
  items: [item],
  total: 21,
  pagina: 1,
  totalPages: 2,
  references: { executores: [], entidades: ["USUARIO"], acoes: ["CRIACAO"] },
};
function mount() {
  return render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <ConsultaAuditoriaPage />
    </QueryClientProvider>,
  );
}
beforeEach(() => vi.resetAllMocks());
afterEach(cleanup);
describe("tela de auditoria", () => {
  it("apresenta consulta, filtros na URL, paginação e detalhe separado", async () => {
    mocks.request.mockImplementation((url: string) =>
      Promise.resolve(
        url.includes("/id")
          ? {
              ...item,
              dadosAnteriores: { status: "ATIVO" },
              dadosNovos: { status: "INATIVO" },
            }
          : list,
      ),
    );
    mount();
    await screen.findByText("Operador fictício");
    expect(screen.getByText("Resumo não registrado")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Data inicial"), {
      target: { value: "2026-11-01" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Aplicar filtros" }));
    expect(mocks.push).toHaveBeenCalledWith(
      expect.stringContaining("inicio=2026-11-01"),
    );
    fireEvent.click(screen.getByRole("button", { name: "Próxima" }));
    expect(mocks.push).toHaveBeenCalledWith(
      "/administracao/auditoria?acao=CRIACAO&pagina=2",
    );
    fireEvent.click(screen.getByRole("button", { name: /Ver detalhes de/ }));
    const dialog = await screen.findByRole("dialog");
    await waitFor(() =>
      expect(within(dialog).getByText('"INATIVO"')).toBeInTheDocument(),
    );
    expect(mocks.request).toHaveBeenCalledWith(
      "/api/administracao/auditoria/id",
    );
  });
  it("apresenta estado vazio", async () => {
    mocks.request.mockResolvedValue({ ...list, items: [], total: 0 });
    mount();
    expect(
      await screen.findByText(/Nenhum evento encontrado/),
    ).toBeInTheDocument();
  });
  it("apresenta acesso negado e não permite exportação", async () => {
    mocks.request.mockRejectedValue(new Error("Acesso não autorizado."));
    mount();
    expect(
      await screen.findByText("Acesso não autorizado."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Exportar CSV" })).toBeDisabled();
  });
});
