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
    vi
      .fn()
      .mockResolvedValue({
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
