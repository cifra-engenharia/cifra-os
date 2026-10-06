import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ContratoRepository } from "./contratos.repository";
import { ContratoService } from "./contratos.service";

const referenceDate = new Date("2026-08-25T15:00:00.000Z");
const validFaixas = [
  {
    id: "faixa-vermelha",
    ordem: 1,
    diasMin: 0,
    diasMax: 15,
    statusVigencia: "A_VENCER" as const,
    semaforo: "VERMELHO" as const,
    ativo: true,
    versao: 1,
  },
  {
    id: "faixa-verde",
    ordem: 2,
    diasMin: 16,
    diasMax: null,
    statusVigencia: "REGULAR" as const,
    semaforo: "VERDE" as const,
    ativo: true,
    versao: 1,
  },
];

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
  const vigencia = {
    getConfiguration: vi.fn(),
    requireValidConfiguration: vi.fn(),
  };

  return {
    repository,
    vigencia,
    service: new ContratoService(repository, vigencia, () => referenceDate),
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
    runtime.vigencia.getConfiguration.mockResolvedValue({
      faixas: validFaixas,
      configuracao: { status: "VALIDA", problemas: [] },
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
    expect(result.vigenciaConfiguration).toEqual({
      status: "VALIDA",
      problemas: [],
    });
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

  it("explicita configuração inválida e não aplica filtros derivados incompletos", async () => {
    runtime.vigencia.getConfiguration.mockResolvedValue({
      faixas: validFaixas.slice(0, 1),
      configuracao: {
        status: "INVALIDA",
        problemas: ["A última faixa precisa ficar sem limite máximo."],
      },
    });
    vi.mocked(runtime.repository.list).mockResolvedValue({
      items: [contratoRecord("contrato", "2026-01-01", "2026-12-31")],
      total: 1,
    });

    const result = await runtime.service.list(
      { statusVigencia: "A_VENCER", semaforo: "VERMELHO" },
      { includeFinancial: false },
    );

    expect(result.filters).toMatchObject({
      statusVigencia: "TODOS",
      semaforo: "TODOS",
    });
    expect(result.items[0]?.vigencia).toBeNull();
    expect(result.vigenciaConfiguration).toEqual({
      status: "INVALIDA",
      problemas: ["A última faixa precisa ficar sem limite máximo."],
    });
  });

  it("entrega o detalhe com a mesma classificação de vigência da listagem", async () => {
    vi.mocked(runtime.repository.findById).mockResolvedValue({
      ...contratoRecord("detalhe", "2026-01-01", "2026-12-31"),
      diretor: { id: "diretor-id", nome: "Diretora" },
      dtEncExec: new Date("2026-11-30T00:00:00.000Z"),
      renovavel: true,
      reajusteDisp: false,
      adtRecomendado: null,
      saldoEstimado: null,
      percExecutado: null,
      tpGarantia: null,
      valorGarantia: null,
      vigGarantia: null,
      nvAlerta: null,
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
      renovavel: null,
      reajusteDisp: null,
      adtRecomendado: null,
      saldoEstimado: null,
      percExecutado: null,
      tpGarantia: null,
      valorGarantia: null,
      vigGarantia: null,
      nvAlerta: null,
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
      renovavel: null,
      reajusteDisp: null,
      adtRecomendado: null,
      saldoEstimado: null,
      percExecutado: null,
      tpGarantia: null,
      valorGarantia: null,
      vigGarantia: null,
      nvAlerta: null,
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
