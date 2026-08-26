import { describe, expect, it, vi } from "vitest";

import type { AuditoriaRepository } from "./auditoria.repository";
import { AuditoriaService } from "./auditoria.service";

function runtime() {
  const repository = {
    list: vi.fn().mockResolvedValue({
      items: [
        {
          id: crypto.randomUUID(),
          modulo: "LICITACOES",
          entidade: "CONTRATO",
          entidadeId: crypto.randomUUID(),
          acao: "CRIACAO",
          dadosAnteriores: null,
          dadosNovos: {
            codigo: "ct-001",
            valorContratual: "125000.50",
          },
          camposAlterados: ["codigo", "valorContratual"],
          usuarioId: null,
          requestId: "request-1",
          versaoEntidade: 1,
          createdAt: new Date("2026-08-26T12:00:00.000Z"),
          usuario: null,
        },
      ],
      total: 1,
      references: { usuarios: [], entidades: [], acoes: [], contratos: [] },
    }),
  } as unknown as AuditoriaRepository;
  return { repository, service: new AuditoriaService(repository) };
}

describe("AuditoriaService", () => {
  it("aplica filtros persistidos e redaction antes de devolver o evento", async () => {
    const r = runtime();
    const contratoId = crypto.randomUUID();
    const result = await r.service.list(
      { contratoId, pagina: "2" },
      { includeFinancial: false },
    );

    expect(r.repository.list).toHaveBeenCalledWith(
      expect.objectContaining({
        contratoId,
        entidade: "CONTRATO",
        pagina: 2,
        pageSize: 20,
      }),
    );
    expect(result.items[0]?.dadosNovos).toEqual({
      codigo: "ct-001",
      valorContratual: "DADO_FINANCEIRO_RESTRITO",
    });
    expect(result.items[0]?.camposAlterados).toEqual([
      "codigo",
      "valorContratual",
    ]);
  });
});
