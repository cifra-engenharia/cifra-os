import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ContratoRepository } from "./contratos.repository";
import { ContratoService } from "./contratos.service";

const referenceDate = new Date("2026-08-25T15:00:00.000Z");

function contratoRecord(
  id: string,
  dtInicioCont: string,
  dtEncVigCont: string,
) {
  return {
    id,
    codigo: id,
    nomeFantasia: `Operação ${id}`,
    contrato: `Contrato ${id}`,
    cliente: { id: "cliente-id", nome: "Cliente" },
    estado: { id: "estado-id", uf: "PE", nome: "Pernambuco" },
    gestor: { id: "gestor-id", nome: "Gestora" },
    situacao: "ATIVO" as const,
    dtInicioCont: new Date(`${dtInicioCont}T00:00:00.000Z`),
    dtInicioVigCont: new Date(`${dtInicioCont}T00:00:00.000Z`),
    dtEncVigCont: new Date(`${dtEncVigCont}T00:00:00.000Z`),
    ativo: true,
    valorContratual: null,
  };
}

function createRuntime() {
  const repository: ContratoRepository = {
    list: vi.fn(),
    export: vi.fn(),
    findById: vi.fn(),
    references: vi.fn(),
    creationReferences: vi.fn(),
    withTransaction: vi.fn(),
  };

  return {
    repository,
    service: new ContratoService(repository, () => referenceDate),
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
    vi.mocked(runtime.repository.export).mockResolvedValue([]);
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
      statusVigencia: "TODOS",
      semaforo: "TODOS",
      pagina: 1,
    });
  });

  it("entrega a classificação já calculada pelo domínio para cada Contrato", async () => {
    vi.mocked(runtime.repository.list).mockResolvedValue({
      items: [contratoRecord("regular", "2026-01-01", "2026-12-31")],
      total: 1,
    });

    const result = await runtime.service.list({}, { includeFinancial: false });

    expect(result.items[0]?.vigencia).toEqual({
      diasRestantesVigencia: 128,
      statusVigencia: "REGULAR",
      semaforo: "VERDE",
    });
    expect(result).not.toHaveProperty("vigenciaConfiguration");
  });

  it("aplica filtros derivados antes de paginar os resultados", async () => {
    const regular = Array.from({ length: 11 }, (_, index) =>
      contratoRecord(`regular-${index}`, "2026-01-01", "2026-12-31"),
    );
    const vencido = contratoRecord("vencido", "2025-01-01", "2025-12-31");
    vi.mocked(runtime.repository.list).mockResolvedValue({
      items: [vencido, ...regular],
      total: 12,
    });

    const result = await runtime.service.list(
      { statusVigencia: "REGULAR", semaforo: "VERDE", pagina: 2 },
      { includeFinancial: false },
    );

    expect(runtime.repository.list).toHaveBeenCalledWith(
      expect.objectContaining({ pageSize: null }),
    );
    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.vigencia?.statusVigencia).toBe("REGULAR");
    expect(result).toMatchObject({ total: 11, pagina: 2, totalPages: 2 });
  });

  it("entrega o detalhe com a mesma classificação de vigência da listagem", async () => {
    vi.mocked(runtime.repository.findById).mockResolvedValue({
      ...contratoRecord("detalhe", "2026-01-01", "2026-12-31"),
      diretor: { id: "diretor-id", nome: "Diretora" },
      dtEncExec: new Date("2026-11-30T00:00:00.000Z"),
      reajusteDisp: false,
      adtRecomendado: null,
      saldoEstimado: null,
      percExecutado: null,
      tpGarantia: null,
      valorGarantia: null,
      vigGarantia: null,
      obs: null,
      versao: 1,
    });

    const result = await runtime.service.detail(
      "b867b75a-1a47-4ee4-a319-c182ae20bfa4",
      {
        includeFinancial: false,
      },
    );

    expect(runtime.repository.findById).toHaveBeenCalledWith(
      "b867b75a-1a47-4ee4-a319-c182ae20bfa4",
      false,
    );
    expect(result?.vigencia).toEqual({
      diasRestantesVigencia: 128,
      statusVigencia: "REGULAR",
      semaforo: "VERDE",
    });
  });

  it("exporta todos os resultados dos filtros derivados e bloqueia acima do limite", async () => {
    const records = Array.from({ length: 10_001 }, (_, index) => ({
      ...contratoRecord(`contrato-${index}`, "2026-01-01", "2026-12-31"),
      diretor: { id: "diretor-id", nome: "Diretora" },
      dtEncExec: new Date("2026-11-30T00:00:00.000Z"),
      reajusteDisp: null,
      adtRecomendado: null,
      saldoEstimado: null,
      percExecutado: null,
      tpGarantia: null,
      valorGarantia: null,
      vigGarantia: null,
      obs: null,
      versao: 1,
    }));
    vi.mocked(runtime.repository.export).mockResolvedValue(
      records.slice(0, 10_000),
    );

    await expect(
      runtime.service.export({ statusVigencia: "REGULAR" }),
    ).resolves.toHaveLength(10_000);

    vi.mocked(runtime.repository.export).mockResolvedValue(records);

    await expect(
      runtime.service.export({ statusVigencia: "REGULAR" }),
    ).rejects.toThrow("A exportação possui mais de 10.000 contratos");
    expect(runtime.repository.export).toHaveBeenCalledWith(
      expect.objectContaining({ statusVigencia: "REGULAR" }),
    );
  });

  it("classifica pelo início da vigência mesmo que a execução já tenha começado", async () => {
    const record = {
      ...contratoRecord("separado", "2026-01-01", "2026-12-31"),
      dtInicioVigCont: new Date("2026-09-01"),
    };
    vi.mocked(runtime.repository.list).mockResolvedValue({
      items: [record],
      total: 1,
    });
    expect(
      (await runtime.service.list({}, { includeFinancial: false })).items[0]
        .vigencia,
    ).toMatchObject({ statusVigencia: "NAO_INICIADO", semaforo: null });
  });

  it("mantém incompletos na listagem e exportação, mas não nos filtros derivados", async () => {
    const record = {
      ...contratoRecord("incompleto", "2026-01-01", "2026-12-31"),
      dtInicioVigCont: null,
      diretor: null,
      dtEncExec: null,
      reajusteDisp: null,
      adtRecomendado: null,
      saldoEstimado: null,
      percExecutado: null,
      tpGarantia: null,
      valorGarantia: null,
      vigGarantia: null,
      obs: null,
      versao: 1,
    };
    vi.mocked(runtime.repository.list).mockResolvedValue({
      items: [record],
      total: 1,
    });
    vi.mocked(runtime.repository.export).mockResolvedValue([record]);
    expect(
      (await runtime.service.list({}, { includeFinancial: true })).items,
    ).toMatchObject([{ vigencia: null }]);
    expect(await runtime.service.export({})).toMatchObject([
      { vigencia: null },
    ]);
    expect(await runtime.service.export({ statusVigencia: "REGULAR" })).toEqual(
      [],
    );
    expect(
      (
        await runtime.service.list(
          { semaforo: "VERDE" },
          { includeFinancial: true },
        )
      ).items,
    ).toEqual([]);
    vi.mocked(runtime.repository.findById).mockResolvedValue(record);
    expect(
      await runtime.service.detail("b867b75a-1a47-4ee4-a319-c182ae20bfa4", {
        includeFinancial: true,
      }),
    ).toMatchObject({ prazoExecDias: null, prazoVigCont: null });
  });

  it.each([
    [60, "VERMELHO"],
    [61, "AMARELO"],
    [90, "AMARELO"],
    [91, "VERDE"],
  ] as const)(
    "mantém classificação e filtros consistentes na listagem, detalhe e exportação aos %i dias",
    async (dias, semaforo) => {
      const record = {
        ...contratoRecord(
          "b867b75a-1a47-4ee4-a319-c182ae20bfa4",
          "2026-01-01",
          "2026-12-31",
        ),
        dtEncVigCont: new Date(Date.UTC(2026, 7, 25 + dias)),
        diretor: null,
        dtEncExec: null,
        reajusteDisp: null,
        adtRecomendado: null,
        saldoEstimado: null,
        percExecutado: null,
        tpGarantia: null,
        valorGarantia: null,
        vigGarantia: null,
        obs: null,
        versao: 1,
      };
      vi.mocked(runtime.repository.list).mockResolvedValue({
        items: [record],
        total: 1,
      });
      vi.mocked(runtime.repository.findById).mockResolvedValue(record);
      vi.mocked(runtime.repository.export).mockResolvedValue([record]);
      const list = await runtime.service.list(
        { semaforo },
        { includeFinancial: false },
      );
      const detail = await runtime.service.detail(record.id, {
        includeFinancial: false,
      });
      const exported = await runtime.service.export({ semaforo });
      expect(list.items).toHaveLength(1);
      expect(exported).toHaveLength(1);
      expect(list.items[0].vigencia).toEqual({
        diasRestantesVigencia: dias,
        semaforo,
        statusVigencia: dias > 90 ? "REGULAR" : "A_VENCER",
      });
      expect(detail?.vigencia).toEqual(list.items[0].vigencia);
      expect(exported[0].vigencia).toEqual(list.items[0].vigencia);
      expect(
        await runtime.service.export({
          semaforo: semaforo === "VERDE" ? "VERMELHO" : "VERDE",
        }),
      ).toEqual([]);
    },
  );

  it("rejeita identificador inválido antes de consultar o banco", async () => {
    await expect(
      runtime.service.detail("invalido", { includeFinancial: false }),
    ).rejects.toThrow();
    expect(runtime.repository.findById).not.toHaveBeenCalled();
  });

  it("mantém responsáveis históricos identificáveis na edição", async () => {
    vi.mocked(runtime.repository.findById).mockResolvedValue({
      ...contratoRecord("detalhe", "2026-01-01", "2026-12-31"),
      diretor: { id: "diretor-historico", nome: "Diretora Histórica" },
      dtEncExec: new Date("2026-11-30T00:00:00.000Z"),
      reajusteDisp: null,
      adtRecomendado: null,
      saldoEstimado: null,
      percExecutado: null,
      tpGarantia: null,
      valorGarantia: null,
      vigGarantia: null,
      obs: null,
      versao: 1,
    });
    vi.mocked(runtime.repository.creationReferences).mockResolvedValue({
      estados: [],
      clientes: [],
      gestores: [],
      diretores: [],
    });

    const result = await runtime.service.editContext(
      "b867b75a-1a47-4ee4-a319-c182ae20bfa4",
      { includeFinancial: false },
    );

    expect(result?.references).toMatchObject({
      gestores: [{ id: "gestor-id", nome: "Gestora" }],
      diretores: [{ id: "diretor-historico", nome: "Diretora Histórica" }],
    });
  });
});
