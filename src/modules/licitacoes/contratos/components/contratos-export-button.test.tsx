import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));

vi.mock("@/components/ui/toast", () => ({ toast }));

import { ContratosExportButton } from "./contratos-export-button";

const filters = {
  busca: "agreste",
  status: "ATIVO" as const,
  situacao: "TODAS" as const,
  estadoId: null,
  clienteId: null,
  gestorId: null,
  diretorId: null,
  statusVigencia: "TODOS" as const,
  semaforo: "TODOS" as const,
  pagina: 2,
};

const fetchMock = vi.fn();
const createObjectUrl = vi.fn(() => "blob:contratos");
const revokeObjectUrl = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("URL", {
    createObjectURL: createObjectUrl,
    revokeObjectURL: revokeObjectUrl,
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("ContratosExportButton", () => {
  it("baixa o CSV com os filtros atuais", async () => {
    const browserUser = userEvent.setup();
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click");
    fetchMock.mockResolvedValue({
      ok: true,
      blob: vi.fn().mockResolvedValue(new Blob(["csv"])),
      headers: new Headers({
        "content-disposition":
          'attachment; filename="contratos-2026-09-15.csv"',
      }),
    });

    render(<ContratosExportButton filters={filters} />);
    const button = screen.getByRole("button", { name: "Exportar CSV" });
    expect(button).toHaveClass("cursor-pointer");
    await browserUser.click(button);

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/licitacoes/contratos/exportacao?busca=agreste&status=ATIVO",
      );
    });
    expect(click).toHaveBeenCalledOnce();
    expect(createObjectUrl).toHaveBeenCalledOnce();
    expect(revokeObjectUrl).toHaveBeenCalledWith("blob:contratos");
    expect(toast.success).toHaveBeenCalledWith("CSV exportado com sucesso.");
  });

  it("informa o erro retornado pela rota", async () => {
    const browserUser = userEvent.setup();
    fetchMock.mockResolvedValue({
      ok: false,
      json: vi.fn().mockResolvedValue({ mensagem: "Refine os filtros." }),
    });

    render(<ContratosExportButton filters={filters} />);
    await browserUser.click(
      screen.getByRole("button", { name: "Exportar CSV" }),
    );

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith("Refine os filtros.");
    });
  });
});
