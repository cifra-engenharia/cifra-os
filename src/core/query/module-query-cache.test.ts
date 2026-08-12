import { afterEach, describe, expect, it, vi } from "vitest";

import { cargosQueryOptions } from "@/modules/rh/cargos/cargos.queries";
import { funcionariosQueryOptions } from "@/modules/rh/funcionarios/funcionarios.queries";

import { createPrivateQueryClient } from "./query-client";

afterEach(() => vi.unstubAllGlobals());

describe("cache das leituras privadas", () => {
  it("reutiliza Cargos ao retornar à mesma combinação de filtros", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      Response.json({
        items: [],
        total: 0,
        pagina: 1,
        totalPages: 1,
        busca: "",
        status: "TODOS",
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const client = createPrivateQueryClient();
    const filters = { busca: "", status: "TODOS" as const, pagina: 1 };

    await client.fetchQuery(cargosQueryOptions(filters));
    await client.fetchQuery(cargosQueryOptions(filters));

    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("separa o cache de Funcionários por filtros e paginação", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      Response.json({
        items: [],
        references: { cargos: [], contratos: [] },
        total: 0,
        pagina: 1,
        totalPages: 1,
        filters: {
          busca: "",
          situacao: "TODOS",
          cargoId: null,
          contratoId: null,
          pagina: 1,
        },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const client = createPrivateQueryClient();
    const base = {
      busca: "",
      situacao: "TODOS" as const,
      cargoId: null,
      contratoId: null,
    };

    await client.fetchQuery(funcionariosQueryOptions({ ...base, pagina: 1 }));
    await client.fetchQuery(funcionariosQueryOptions({ ...base, pagina: 2 }));
    await client.fetchQuery(funcionariosQueryOptions({ ...base, pagina: 1 }));

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
