import type {
  ContratoDetailRecord,
  ContratoExportRecord,
  ContratoListRecord,
  ContratoListResult,
  ContratoReferences,
  ContratoRepository,
} from "./contratos.repository";
import { ContratoError } from "./contratos.errors";
import { z } from "zod";
import {
  CONTRATO_PAGE_SIZE,
  contratoListSchema,
  createContratoSchema,
  changeContratoStatusSchema,
  updateContratoSchema,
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
  requireValidConfiguration(): Promise<FaixaVigenciaRecord[]>;
};

type WriteContext = { usuarioId: string; requestId: string };

type ClassifiedContratoListRecord = ContratoListRecord & {
  vigencia: ContratoVigenciaClassification | null;
};

export type ContratoExportItem = ContratoExportRecord & {
  vigencia: ContratoVigenciaClassification | null;
};

export const CONTRATO_EXPORT_LIMIT = 10_000;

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

  async creationContext() {
    const [references, { configuracao }] = await Promise.all([
      this.repository.creationReferences(),
      this.vigencia.getConfiguration(),
    ]);
    return { references, vigenciaConfiguration: configuracao };
  }

  async editContext(id: string, options: { includeFinancial: boolean }) {
    const [detail, references] = await Promise.all([
      this.detail(id, options),
      this.repository.creationReferences(),
    ]);
    return detail
      ? {
          detail,
          references: {
            ...references,
            gestores: includeHistoricalReference(
              references.gestores,
              detail.gestor,
            ),
            diretores: includeHistoricalReference(
              references.diretores,
              detail.diretor,
            ),
          },
        }
      : null;
  }

  async export(input: unknown): Promise<ContratoExportItem[]> {
    const requestedFilters = contratoListSchema.parse(input);
    const { faixas, configuracao } = await this.vigencia.getConfiguration();
    const filters =
      configuracao.status === "VALIDA"
        ? requestedFilters
        : {
            ...requestedFilters,
            statusVigencia: "TODOS" as const,
            semaforo: "TODOS" as const,
          };
    const items = await this.repository.export(filters);
    const classified =
      configuracao.status === "VALIDA"
        ? items.map((item) => ({
            ...item,
            vigencia: classifyContratoVigencia({
              dtInicioCont: item.dtInicioCont,
              dtEncVigCont: item.dtEncVigCont,
              referencia: this.now(),
              faixas,
            }),
          }))
        : items.map((item) => ({ ...item, vigencia: null }));
    const filtered = classified.filter(
      ({ vigencia }) =>
        vigencia !== null &&
        (filters.statusVigencia === "TODOS" ||
          vigencia.statusVigencia === filters.statusVigencia) &&
        (filters.semaforo === "TODOS" ||
          vigencia.semaforo === filters.semaforo),
    );
    const result =
      filters.statusVigencia === "TODOS" && filters.semaforo === "TODOS"
        ? classified
        : filtered;

    if (result.length > CONTRATO_EXPORT_LIMIT) {
      throw new ContratoError("CONTRATO_EXPORTACAO_LIMITE_EXCEDIDO");
    }

    return result;
  }

  async create(input: unknown, context: WriteContext) {
    const data = createContratoSchema.parse(input);
    await this.vigencia.requireValidConfiguration();

    return this.repository.withTransaction(async (transaction) => {
      await transaction.acquireLocks([`contrato:codigo:${data.codigo}`]);
      if (await transaction.findActiveByCode(data.codigo)) {
        throw new ContratoError("CONTRATO_CODIGO_DUPLICADO");
      }
      await transaction.validateAssignments(data);
      const contrato = await transaction.create(data);
      await transaction.createAudit({
        contratoId: contrato.id,
        usuarioId: context.usuarioId,
        requestId: context.requestId,
        version: contrato.versao,
        next: contratoAuditData(contrato),
        changedFields: Object.keys(contratoAuditData(contrato)),
      });
      return contrato;
    });
  }

  async update(input: unknown, context: WriteContext) {
    const data = updateContratoSchema.parse(input);
    return this.repository.withTransaction(async (transaction) => {
      await transaction.acquireLocks([`contrato:${data.id}`]);
      const previous = await transaction.findForUpdate(data.id);
      if (!previous) throw new ContratoError("CONTRATO_NAO_ENCONTRADO");
      if (!previous.ativo) throw new ContratoError("CONTRATO_INATIVO");
      await transaction.validateAssignments(data);
      const next = await transaction.update(data);
      const beforeAudit = contratoAuditData(previous);
      const nextAudit = contratoAuditData(next);
      const changedFields = Object.keys(nextAudit).filter(
        (key) =>
          JSON.stringify(beforeAudit[key as keyof typeof beforeAudit]) !==
          JSON.stringify(nextAudit[key as keyof typeof nextAudit]),
      );
      await transaction.createUpdateAudit({
        contratoId: next.id,
        usuarioId: context.usuarioId,
        requestId: context.requestId,
        version: next.versao,
        previous: beforeAudit,
        next: nextAudit,
        changedFields,
      });
      return next;
    });
  }

  async inactivate(input: unknown, context: WriteContext) {
    return this.changeStatus(input, false, "INATIVACAO", context);
  }

  async reactivate(input: unknown, context: WriteContext) {
    return this.changeStatus(input, true, "REATIVACAO", context);
  }

  private async changeStatus(
    input: unknown,
    ativo: boolean,
    action: "INATIVACAO" | "REATIVACAO",
    context: WriteContext,
  ) {
    const data = changeContratoStatusSchema.parse(input);
    return this.repository.withTransaction(async (transaction) => {
      await transaction.acquireLocks([
        `contrato:${data.id}`,
        ...(ativo && data.codigo ? [`contrato:codigo:${data.codigo}`] : []),
      ]);
      const previous = await transaction.findForUpdate(data.id);
      if (!previous) throw new ContratoError("CONTRATO_NAO_ENCONTRADO");
      if (previous.ativo === ativo)
        throw new ContratoError("CONTRATO_TRANSICAO_INVALIDA");
      const codigo = ativo ? (data.codigo ?? previous.codigo) : undefined;
      const activeByCode = ativo
        ? await transaction.findActiveByCode(codigo!)
        : null;
      if (activeByCode && activeByCode.id !== previous.id)
        throw new ContratoError("CONTRATO_CODIGO_DUPLICADO");
      const next = await transaction.changeStatus({
        id: data.id,
        versao: data.versao,
        ativo,
        codigo,
      });
      const beforeAudit = contratoAuditData(previous);
      const nextAudit = {
        ...contratoAuditData(next),
        justificativa: data.justificativa,
      };
      await transaction.createUpdateAudit({
        contratoId: next.id,
        usuarioId: context.usuarioId,
        requestId: context.requestId,
        version: next.versao,
        previous: beforeAudit,
        next: nextAudit,
        changedFields: [
          "ativo",
          ...(codigo && codigo !== previous.codigo ? ["codigo"] : []),
        ],
        action,
      });
      return next;
    });
  }
}

function includeHistoricalReference(
  references: Array<{ id: string; nome: string }>,
  responsible: { id: string; nome: string },
) {
  return references.some(({ id }) => id === responsible.id)
    ? references
    : [...references, responsible].sort((left, right) =>
        left.nome.localeCompare(right.nome, "pt-BR"),
      );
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

function contratoAuditData(contrato: {
  codigo: string;
  estadoId: string;
  contrato: string;
  nomeFantasia: string;
  gestorId: string;
  diretorId: string;
  clienteId: string;
  dtInicioCont: Date;
  dtEncExec: Date;
  dtEncVigCont: Date;
  situacao: string;
  renovavel: boolean | null;
  reajusteDisp: boolean | null;
  adtRecomendado: boolean | null;
  valorContratual: { toString(): string };
  saldoEstimado: { toString(): string } | null;
  percExecutado: { toString(): string } | null;
  tpGarantia: string | null;
  valorGarantia: { toString(): string } | null;
  vigGarantia: Date | null;
  nvAlerta: number | null;
  obs: string | null;
  ativo: boolean;
  versao: number;
}) {
  return {
    codigo: contrato.codigo,
    estadoId: contrato.estadoId,
    contrato: contrato.contrato,
    nomeFantasia: contrato.nomeFantasia,
    gestorId: contrato.gestorId,
    diretorId: contrato.diretorId,
    clienteId: contrato.clienteId,
    dtInicioCont: contrato.dtInicioCont.toISOString(),
    dtEncExec: contrato.dtEncExec.toISOString(),
    dtEncVigCont: contrato.dtEncVigCont.toISOString(),
    situacao: contrato.situacao,
    renovavel: contrato.renovavel,
    reajusteDisp: contrato.reajusteDisp,
    adtRecomendado: contrato.adtRecomendado,
    valorContratual: contrato.valorContratual.toString(),
    saldoEstimado: contrato.saldoEstimado?.toString() ?? null,
    percExecutado: contrato.percExecutado?.toString() ?? null,
    tpGarantia: contrato.tpGarantia,
    valorGarantia: contrato.valorGarantia?.toString() ?? null,
    vigGarantia: contrato.vigGarantia?.toISOString() ?? null,
    nvAlerta: contrato.nvAlerta,
    obs: contrato.obs,
    ativo: contrato.ativo,
    versao: contrato.versao,
  };
}
