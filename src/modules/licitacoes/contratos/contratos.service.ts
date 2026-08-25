import type {
  ContratoListResult,
  ContratoReferences,
  ContratoRepository,
} from "./contratos.repository";
import {
  CONTRATO_PAGE_SIZE,
  contratoListSchema,
  type ContratoListInput,
} from "./contratos.schemas";

export class ContratoService {
  constructor(private readonly repository: ContratoRepository) {}

  async list(
    input: unknown,
    options: { includeFinancial: boolean },
  ): Promise<
    ContratoListResult & {
      pagina: number;
      pageSize: number;
      totalPages: number;
      filters: ContratoListInput;
      references: ContratoReferences;
    }
  > {
    const filters = contratoListSchema.parse(input);
    const [initialResult, references] = await Promise.all([
      this.repository.list({
        ...filters,
        pageSize: CONTRATO_PAGE_SIZE,
        includeFinancial: options.includeFinancial,
      }),
      this.repository.references(),
    ]);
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
    };
  }
}
