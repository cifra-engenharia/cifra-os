import { render, screen, cleanup } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { QueryProvider } from "@/core/query/query-provider";
import { Proximos } from "./proximos";
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it("leva ao mês e ao evento no Início", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        eventos: [
          {
            id: "123",
            inicio: "2027-01-01T10:00",
            titulo: "Planejamento",
            categoria: "Reunião",
          },
        ],
      }),
    }),
  );
  render(
    <QueryProvider>
      <Proximos />
    </QueryProvider>,
  );
  expect(
    await screen.findByRole("link", { name: /Planejamento/ }),
  ).toHaveAttribute("href", "/calendario?mes=2027-01&evento=123");
});
it.each([0, 1, 4])(
  "informa apenas os eventos restantes (%i)",
  async (restantes) => {
    const eventos = ["Reunião", "Encontro"].map((titulo, id) => ({
      titulo,
      id: String(id),
      inicio: "2027-01-01T10:00",
      categoria: "Reunião",
    }));
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => ({ eventos, restantes }),
      })),
    );
    render(
      <QueryProvider>
        <Proximos />
      </QueryProvider>,
    );
    await screen.findByText("Encontro");
    expect(screen.getByText("Ver calendário")).toHaveAttribute(
      "href",
      "/calendario",
    );
    if (restantes === 0) expect(screen.queryByText(/Há mais/)).toBeNull();
    else
      expect(
        screen.getByText(
          restantes === 1
            ? "Há mais 1 evento no calendário."
            : "Há mais 4 eventos no calendário.",
        ),
      ).toBeVisible();
  },
);
