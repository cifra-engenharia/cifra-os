import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import PortaisPage from "./page";

const lotacao = vi.hoisted(() => vi.fn());
vi.mock("@/modules/auth/lotacao/lotacao.server", () => ({
  requireLotacao: lotacao,
}));
vi.mock("@/core/database/prisma", () => ({ prisma: {} }));

afterEach(cleanup);

it("mostra todas as UFs e permite abrir apenas a lotação no mapa e na lista", async () => {
  lotacao.mockResolvedValue({ ufLotacao: "SE" });
  render(await PortaisPage());
  const mapa = screen.getByRole("group", { name: "Mapa por estado" });
  const lista = screen.getByRole("list", { name: "Estados" });
  for (const uf of ["PE", "AL", "SE", "PI"]) {
    expect(within(mapa).getByText(uf)).toBeInTheDocument();
    expect(within(lista).getByText(uf)).toBeInTheDocument();
  }
  for (const origem of [mapa, lista]) {
    const links = within(origem).getAllByRole("link");
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute("href", "/portais/sergipe");
    expect(links[0]).toHaveAccessibleName(/Sergipe.*Sua lotação/);
  }
});

it("mantém as quatro opções do Admin sem indicar lotação", async () => {
  lotacao.mockResolvedValue({ ufLotacao: null });
  render(await PortaisPage());
  for (const nome of ["Pernambuco", "Alagoas", "Sergipe", "Piauí"]) {
    expect(screen.getAllByRole("link", { name: nome })).toHaveLength(2);
  }
  expect(screen.queryByText("Sua lotação")).toBeNull();
});
