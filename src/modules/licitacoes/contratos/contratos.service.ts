import type {
  ContratoDetailRecord,
  ContratoListRecord,
  ContratoListResult,
  ContratoReferences,
  ContratoRepository,
} from "./contratos.repository";
import { z } from "zod";
import {
  CONTRATO_PAGE_SIZE,
  contratoListSchema,
  type ContratoListInput,
} from "./contratos.schemas";
import {
  classifyContratoVigencia,
  type ContratoVigenciaClassification,
} from "../vigencia/vigencia.classifier";
import type { VigenciaConfigurationValidation } from "../vigencia/vigencia.configuration";
import type { FaixaVigenciaRecord } from "../vigencia/vigencia.repository";

type VigenciaConfigurationReader = {
  getConfiguration(): Promise<{
    faixas: FaixaVigenciaRecord[];
    configuracao: VigenciaConfigurationValidation;
  }>;
};

type ClassifiedContratoListRecord = ContratoListRecord & {
  vigencia: ContratoVigenciaClassification | null;
};

export class ContratoService {
  constructor(
    private readonly repository: ContratoRepository,
    private readonly vigencia: VigenciaConfigurationReader,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async list(
    input: unknown,
    options: { includeFinancial: boolean },
  ): Promise<
    Omit<ContratoListResult, "items"> & {
      items: ClassifiedContratoListRecord[];
      pagina: number;
      pageSize: number;
      totalPages: number;
      filters: ContratoListInput;
      references: ContratoReferences;
      vigenciaConfiguration: VigenciaConfigurationValidation;
    }
  > {
    const requestedFilters = contratoListSchema.parse(input);
    const [{ faixas, configuracao }, references] = await Promise.all([
      this.vigencia.getConfiguration(),
      this.repository.references(),
    ]);
    const filters =
      configuracao.status === "VALIDA"
        ? requestedFilters
        : {
            ...requestedFilters,
            statusVigencia: "TODOS" as const,
            semaforo: "TODOS" as const,
          };
    const hasDerivedFilters =
      filters.statusVigencia !== "TODOS" || filters.semaforo !== "TODOS";

    if (hasDerivedFilters) {
      const baseResult = await this.repository.list({
        ...filters,
        pagina: 1,
        pageSize: null,
        includeFinancial: options.includeFinancial,
      });
      const classified = classifyItems(baseResult.items, faixas, this.now());
      const filtered = classified.filter(
        ({ vigencia }) =>
          vigencia !== null &&
          (filters.statusVigencia === "TODOS" ||
            vigencia.statusVigencia === filters.statusVigencia) &&
          (filters.semaforo === "TODOS" ||
            vigencia.semaforo === filters.semaforo),
      );
      const total = filtered.length;
      const totalPages = Math.max(1, Math.ceil(total / CONTRATO_PAGE_SIZE));
      const pagina =
        total > 0 && filters.pagina > totalPages ? totalPages : filters.pagina;
      const start = (pagina - 1) * CONTRATO_PAGE_SIZE;

      return {
        items: filtered.slice(start, start + CONTRATO_PAGE_SIZE),
        total,
        pagina,
        pageSize: CONTRATO_PAGE_SIZE,
        totalPages,
        filters: { ...filters, pagina },
        references,
        vigenciaConfiguration: configuracao,
      };
    }

    const initialResult = await this.repository.list({
      ...filters,
      pageSize: CONTRATO_PAGE_SIZE,
      includeFinancial: options.includeFinancial,
    });
    const totalPages = Math.max(
      1,
      Math.ceil(initialResult.total / CONTRATO_PAGE_SIZE),
    );
    const pagina =
      initialResult.total > 0 && filters.pagina > totalPages
        ? totalPages
        : filters.pagina;
    const result =
      pagina === filters.pagina
        ? initialResult
        : await this.repository.list({
            ...filters,
            pagina,
            pageSize: CONTRATO_PAGE_SIZE,
            includeFinancial: options.includeFinancial,
          });

    return {
      ...result,
      pagina,
      pageSize: CONTRATO_PAGE_SIZE,
      totalPages,
      filters: { ...filters, pagina },
      references,
      items:
        configuracao.status === "VALIDA"
          ? classifyItems(result.items, faixas, this.now())
          : result.items.map((item) => ({ ...item, vigencia: null })),
      vigenciaConfiguration: configuracao,
    };
  }

  async detail(
    id: string,
    options: { includeFinancial: boolean },
  ): Promise<
    | (ContratoDetailRecord & {
        vigencia: ContratoVigenciaClassification | null;
        vigenciaConfiguration: VigenciaConfigurationValidation;
      })
    | null
  > {
    const contratoId = z.uuid().parse(id);
    const [contrato, { faixas, configuracao }] = await Promise.all([
      this.repository.findById(contratoId, options.includeFinancial),
      this.vigencia.getConfiguration(),
    ]);
    if (!contrato) return null;

    return {
      ...contrato,
      vigencia:
        configuracao.status === "VALIDA"
          ? classifyContratoVigencia({
              dtInicioCont: contrato.dtInicioCont,
              dtEncVigCont: contrato.dtEncVigCont,
              referencia: this.now(),
              faixas,
            })
          : null,
      vigenciaConfiguration: configuracao,
    };
  }
}

function classifyItems(
  items: ContratoListRecord[],
  faixas: FaixaVigenciaRecord[],
  referencia: Date,
): ClassifiedContratoListRecord[] {
  return items.map((item) => ({
    ...item,
    vigencia: classifyContratoVigencia({
      dtInicioCont: item.dtInicioCont,
      dtEncVigCont: item.dtEncVigCont,
      referencia,
      faixas,
    }),
  }));
}
