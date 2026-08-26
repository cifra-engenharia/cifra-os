import type { Prisma } from "@/generated/prisma/client";

import type {
  AuditoriaReferences,
  AuditoriaRecord,
  AuditoriaRepository,
} from "./auditoria.repository";
import {
  AUDITORIA_PAGE_SIZE,
  auditoriaListSchema,
  type AuditoriaListInput,
} from "./auditoria.schemas";
import { redactAuditFinancialValues } from "./auditoria.redaction";

export class AuditoriaService {
  constructor(private readonly repository: AuditoriaRepository) {}

  async list(
    input: unknown,
    options: { includeFinancial: boolean },
  ): Promise<AuditoriaListOutput> {
    const filters = auditoriaListSchema.parse(input);
    const normalizedFilters = filters.contratoId
      ? { ...filters, entidade: "CONTRATO" }
      : filters;
    const result = await this.repository.list({
      ...normalizedFilters,
      pageSize: AUDITORIA_PAGE_SIZE,
    });
    const totalPages = Math.max(
      1,
      Math.ceil(result.total / AUDITORIA_PAGE_SIZE),
    );
    if (filters.pagina > totalPages && result.total > 0) {
      return this.list({ ...normalizedFilters, pagina: totalPages }, options);
    }

    return {
      ...result,
      items: result.items.map((event) =>
        sanitizeEvent(event, options.includeFinancial),
      ),
      pagina: filters.pagina,
      totalPages,
      filters: normalizedFilters,
    };
  }
}

export type AuditoriaListOutput = {
  items: AuditoriaRecord[];
  total: number;
  pagina: number;
  totalPages: number;
  filters: AuditoriaListInput;
  references: AuditoriaReferences;
};

function sanitizeEvent(
  event: AuditoriaRecord,
  includeFinancial: boolean,
): AuditoriaRecord {
  const sanitize = (value: Prisma.JsonValue | null) =>
    value === null ? null : redactAuditFinancialValues(value, includeFinancial);
  return {
    ...event,
    dadosAnteriores: sanitize(event.dadosAnteriores),
    dadosNovos: sanitize(event.dadosNovos),
    camposAlterados: sanitize(event.camposAlterados),
  };
}
