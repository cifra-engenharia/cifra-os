import { randomUUID } from "node:crypto";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ReconciliacaoPanel } from "./reconciliacao-panel";
afterEach(() => vi.unstubAllGlobals());
describe("conferência de contas", () => {
  it("exige confirmação e preserva a chave após resposta perdida", async () => {
    const id = randomUUID();
    const detail = {
      origem: "SUBSTITUICAO",
      id,
      versao: 1,
      status: "PREPARADA",
      emailAnterior: null,
      emailPretendido: "fixture@cifraengenharia.com.br",
      emailAuth: null,
      inconsistente: true,
      encerrada: false,
      tentativas: [],
    };
    const bodies: unknown[] = [];
    let release!: () => void;
    const delayed = new Promise<void>((resolve) => {
      release = resolve;
    });
    const fetchMock = vi.fn(async (_url, init?: RequestInit) => {
      if (!init?.body)
        return Response.json([
          {
            id,
            origem: "SUBSTITUICAO",
            email: detail.emailPretendido,
            status: "PREPARADA",
          },
        ]);
      const body = JSON.parse(String(init.body));
      if (body.comando === "CONFERIR") return Response.json(detail);
      bodies.push(body);
      if (bodies.length === 1) await delayed;
      throw new Error("Conexão interrompida");
    });
    vi.stubGlobal("fetch", fetchMock);
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ReconciliacaoPanel />
      </QueryClientProvider>,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Consultar operações" }),
    );
    fireEvent.click(
      await screen.findByRole("button", {
        name: "Conferir fixture@cifraengenharia.com.br",
      }),
    );
    const execute = await screen.findByRole("button", {
      name: "Executar reconciliação",
    });
    fireEvent.click(execute);
    expect(await screen.findByRole("alert")).toHaveTextContent("confirme");
    expect(bodies).toHaveLength(0);
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(execute);
    await waitFor(() => expect(bodies).toHaveLength(1));
    const pending = screen.getByRole("button", {
      name: "Conferir mesma tentativa",
    });
    expect(pending).toBeDisabled();
    fireEvent.click(pending);
    expect(bodies).toHaveLength(1);
    release();
    await screen.findByText("Conexão interrompida");
    fireEvent.click(
      screen.getByRole("button", { name: "Conferir mesma tentativa" }),
    );
    await waitFor(() => expect(bodies).toHaveLength(2));
    expect(bodies[1]).toEqual(bodies[0]);
  });
});
