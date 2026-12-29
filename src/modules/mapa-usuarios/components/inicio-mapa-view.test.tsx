import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { QueryProvider } from "@/core/query/query-provider";
import { QueryClientProvider } from "@tanstack/react-query";
import { createPrivateQueryClient } from "@/core/query/query-client";
import { mapaUsuariosQueryKeys } from "../mapa-usuarios.queries";
import type { MapaUsuariosCanvasProps } from "./mapa-usuarios-canvas";
import { InicioMapaView } from "./inicio-mapa-view";

const canvasSpy = vi.hoisted(() => vi.fn());

vi.mock("@/modules/calendario/proximos",()=>({Proximos:()=>null}))
vi.mock("./aniversariantes", () => ({ Aniversariantes: () => null }));

vi.mock("next/dynamic", () => ({
  default: () => {
    return function MockMapaUsuariosCanvas(props: MapaUsuariosCanvasProps) {
      canvasSpy(props);
      return (
        <div
          data-testid="mock-mapa-canvas"
          data-selected={props.selectedUserId ?? ""}
          data-focus-count={String(props.focusRequestId)}
        />
      );
    };
  },
}));

vi.mock("./presenca-tracker", () => ({
  usePresencaLocalizacao: () => ({
    localizacaoStatus: "DISPONIVEL",
    solicitarLocalizacaoNovamente: vi.fn(),
  }),
}));

const sampleResponse = {
  atualizadoEm: "2026-12-11T15:02:00.000Z",
  resumo: { total: 3, online: 1, offline: 2 },
  usuarios: [
    {
      id: "11111111-1111-4111-8111-111111111111",
      nome: "João Pedro",
      fotoId: "11111111-1111-4111-8111-111111111111",
      telefoneFuncional: "81999991111",
      online: true,
      latitude: -8.0476,
      longitude: -34.877,
      localizacaoStatus: "DISPONIVEL",
      localizacaoAtualizadaEm: "2026-12-11T15:01:30.000Z",
    },
    {
      id: "22222222-2222-4222-8222-222222222222",
      nome: "Maria Clara",
      fotoId: null,
      telefoneFuncional: "81988882222",
      online: false,
      latitude: -7.1195,
      longitude: -34.845,
      localizacaoStatus: "DISPONIVEL",
      localizacaoAtualizadaEm: "2026-12-11T13:10:00.000Z",
    },
    {
      id: "33333333-3333-4333-8333-333333333333",
      nome: "Lucas Andrade",
      fotoId: null,
      telefoneFuncional: null,
      online: false,
      latitude: null,
      longitude: null,
      localizacaoStatus: "NAO_OBTIDA",
      localizacaoAtualizadaEm: null,
    },
  ],
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  canvasSpy.mockClear();
});

describe("InicioMapaView", () => {
  it("apresenta busca e presença antes do mapa e combina os filtros da lista", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true, json: async () => sampleResponse,
    }));
    const user = userEvent.setup();
    render(<QueryProvider><InicioMapaView /></QueryProvider>);
    const busca = screen.getByRole("searchbox");
    const grupo = screen.getByRole("group", { name: "Filtrar por status" });
    const mapa = screen.getByTestId("mock-mapa-canvas");
    expect(busca).toAppearBefore(mapa);
    expect(grupo).toAppearBefore(mapa);

    await user.click(await screen.findByRole("button", { name: /Offline.*2/ }));
    await user.type(busca, "joao");
    expect(screen.getByText(/Nenhum usuário encontrado/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Online.*1/ }));
    expect(screen.getByText("João Pedro")).toBeInTheDocument();
    expect(screen.queryByText("Maria Clara")).not.toBeInTheDocument();
  });

  it("mantém a lista visível durante a consulta automática", async () => {
    const client = createPrivateQueryClient();
    client.setQueryData(mapaUsuariosQueryKeys.list(), sampleResponse, { updatedAt: 1 });
    const request = vi.fn().mockReturnValue(new Promise(() => {}));
    vi.stubGlobal("fetch", request);
    render(<QueryClientProvider client={client}><InicioMapaView /></QueryClientProvider>);
    await waitFor(() => expect(request).toHaveBeenCalled());
    expect(screen.getByText("João Pedro")).toBeVisible();
    expect(screen.queryByText("Atualizando usuários…")).not.toBeInTheDocument();
  });

  it("troca a espera pelo erro e permite tentar novamente", async () => {
    const client = createPrivateQueryClient();
    client.setDefaultOptions({ queries: { retry: false } });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce({ ok: false })
      .mockResolvedValue({ ok: true, json: async () => sampleResponse }));
    render(<QueryClientProvider client={client}><InicioMapaView /></QueryClientProvider>);
    await userEvent.click(await screen.findByRole("button", { name: "Tentar novamente" }));
    expect(await screen.findByText("João Pedro")).toBeVisible();
    expect(screen.queryByText("Carregando lista de usuários")).not.toBeInTheDocument();
  });

  it("mostra a órbita na carga inicial e na atualização manual até receber os dados", async () => {
    const response = { ok: true, json: async () => sampleResponse };
    const refresh = Promise.withResolvers<typeof response>();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(response).mockReturnValue(refresh.promise));
    render(<QueryProvider><InicioMapaView /></QueryProvider>);
    expect(screen.getByRole("status", { name: "Carregando lista de usuários" })).toBeVisible();
    await screen.findByText("João Pedro");
    await userEvent.click(screen.getByRole("button", { name: "Atualizar mapa e listagem" }));
    expect(screen.getByRole("status", { name: "Atualizando usuários…" })).toBeVisible();
    refresh.resolve(response);
    await screen.findByText("João Pedro");
    expect(screen.queryByText("Atualizando usuários…")).not.toBeInTheDocument();
  });

  it("lista usuários com telefone funcional, status e indicação quando sem localização, filtrando pela busca", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => sampleResponse,
      }),
    );
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;

    const user = userEvent.setup();
    render(
      <QueryProvider>
        <InicioMapaView />
      </QueryProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText("João Pedro")).toBeInTheDocument();
    });

    expect(screen.getByText("(81) 99999-1111")).toBeInTheDocument();
    expect(screen.getByText("Lucas Andrade")).toBeInTheDocument();
    const joaoRow = screen.getByRole("button", { name: "João Pedro" }).closest("td");
    expect(joaoRow).not.toHaveTextContent("52998224725");
    expect(screen.getByText("Localização não disponível")).toBeInTheDocument();
    expect(screen.getByText("Não informado")).toBeInTheDocument();

    // Clica em funcionário com localização -> foca no mapa
    await user.click(screen.getByRole("button", { name: "João Pedro" }));
    const canvas = screen.getByTestId("mock-mapa-canvas");
    expect(canvas).toHaveAttribute(
      "data-selected",
      "11111111-1111-4111-8111-111111111111",
    );
    expect(canvas).toHaveAttribute("data-focus-count", "1");
    expect(scrollIntoView).toHaveBeenCalled();

    // Filtra por telefone funcional (somente dígitos)
    const searchInput = screen.getByRole("searchbox", {
      name: /pesquisar usuários/i,
    });
    await user.type(searchInput, "98888");
    expect(screen.getByText("Maria Clara")).toBeInTheDocument();
    expect(screen.queryByText("João Pedro")).not.toBeInTheDocument();
    expect(screen.queryByText("Lucas Andrade")).not.toBeInTheDocument();
  });
});
