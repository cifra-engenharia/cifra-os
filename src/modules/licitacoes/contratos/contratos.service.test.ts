import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ContratoRepository } from "./contratos.repository";
import { ContratoService } from "./contratos.service";

function createRuntime() {
  const repository: ContratoRepository = {
    list: vi.fn(),
    references: vi.fn(),
  };

  return {
    repository,
    service: new ContratoService(repository),
  };
}

describe("ContratoService", () => {
  let runtime: ReturnType<typeof createRuntime>;

  beforeEach(() => {
    runtime = createRuntime();
    vi.mocked(runtime.repository.list).mockResolvedValue({
      items: [],
      total: 24,
    });
    vi.mocked(runtime.repository.references).mockResolvedValue({
      estados: [],
      clientes: [],
      gestores: [],
      diretores: [],
    });
  });

  it("normaliza filtros, pagina e informa ao repositório se valores podem ser lidos", async () => {
    const result = await runtime.service.list(
      {
        busca: "  saneamento  ",
        status: "ATIVO",
        situacao: "SUSPENSO",
        estadoId: crypto.randomUUID(),
        clienteId: crypto.randomUUID(),
        gestorId: crypto.randomUUID(),
        diretorId: crypto.randomUUID(),
        pagina: "2",
      },
      { includeFinancial: false },
    );

    expect(runtime.repository.list).toHaveBeenCalledWith({
      ...result.filters,
      pageSize: 10,
      includeFinancial: false,
    });
    expect(result).toMatchObject({ pagina: 2, totalPages: 3, total: 24 });
    expect(runtime.repository.references).toHaveBeenCalledOnce();
  });

  it("restringe filtros inválidos aos padrões seguros", async () => {
    const result = await runtime.service.list(
      {
        status: "REMOVIDO",
        situacao: "DESCONHECIDA",
        estadoId: "não-é-uuid",
        pagina: "-3",
      },
      { includeFinancial: true },
    );

    expect(result.filters).toEqual({
      busca: "",
      status: "TODOS",
      situacao: "TODAS",
      estadoId: null,
      clienteId: null,
      gestorId: null,
      diretorId: null,
      pagina: 1,
    });
  });
});
