import { contratoTermDays } from "./contratos.presentation";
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
type WriteContext = {
  usuarioId: string;
  requestId: string;
  authorizeFinancial?: () => Promise<void>;
};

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
    }
  > {
    const filters = contratoListSchema.parse(input);
    const references = await this.repository.references();
    const hasDerivedFilters =
      filters.statusVigencia !== "TODOS" || filters.semaforo !== "TODOS";

    if (hasDerivedFilters) {
      const baseResult = await this.repository.list({
        ...filters,
        pagina: 1,
        pageSize: null,
        includeFinancial: options.includeFinancial,
      });
      const classified = classifyItems(baseResult.items, this.now());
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
      items: classifyItems(result.items, this.now()),
    };
  }

  async detail(
    id: string,
    options: { includeFinancial: boolean },
  ): Promise<
    | (ContratoDetailRecord & {
        prazoExecDias: number | null;
        prazoVigCont: number | null;
        vigencia: ContratoVigenciaClassification | null;
      })
    | null
  > {
    const contratoId = z.uuid().parse(id);
    const contrato = await this.repository.findById(
      contratoId,
      options.includeFinancial,
    );
    if (!contrato) return null;

    return {
      ...contrato,
      prazoExecDias: contratoTermDays(
        contrato.dtInicioCont,
        contrato.dtEncExec,
      ),
      prazoVigCont: contratoTermDays(
        contrato.dtInicioVigCont,
        contrato.dtEncVigCont,
      ),
      vigencia: classifyContratoVigencia({
        dtInicioVigCont: contrato.dtInicioVigCont,
        dtEncVigCont: contrato.dtEncVigCont,
        referencia: this.now(),
      }),
    };
  }

  async creationContext() {
    return { references: await this.repository.creationReferences() };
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
    const filters = contratoListSchema.parse(input);
    const items = await this.repository.export(filters);
    const referencia = this.now();
    const classified = items.map((item) => ({
      ...item,
      vigencia: classifyContratoVigencia({
        dtInicioVigCont: item.dtInicioVigCont,
        dtEncVigCont: item.dtEncVigCont,
        referencia,
      }),
    }));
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

    return this.repository.withTransaction(async (transaction) => {
      await transaction.acquireLocks(
        data.codigo ? [`contrato:codigo:${data.codigo}`] : [],
      );
      if (data.codigo && (await transaction.findActiveByCode(data.codigo))) {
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
      const previousIds = new Set(previous.garantias.map((item) => item.id));
      if (data.garantias?.some((item) => item.id && !previousIds.has(item.id)))
        throw new ContratoError("CONTRATO_GARANTIA_INVALIDA");
      const removed =
        data.garantias !== undefined &&
        previous.garantias.some(
          (item) => !data.garantias!.some((next) => next.id === item.id),
        );
      const financial =
        [data.valorContratual, data.saldoEstimado, data.percExecutado].some(
          (value) => value !== undefined,
        ) ||
        data.garantias?.some((item) =>
          item.id
            ? item.valorGarantia !== undefined
            : item.valorGarantia != null,
        );
      if (removed || financial) {
        if (!context.authorizeFinancial)
          throw new ContratoError("CONTRATO_GARANTIA_PERMISSAO");
        await context.authorizeFinancial();
      }
      if (data.codigo) {
        await transaction.acquireLocks([`contrato:codigo:${data.codigo}`]);
        const duplicate = await transaction.findActiveByCode(data.codigo);
        if (duplicate && duplicate.id !== data.id)
          throw new ContratoError("CONTRATO_CODIGO_DUPLICADO");
      }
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
      await transaction.acquireLocks([`contrato:${data.id}`]);
      const previous = await transaction.findForUpdate(data.id);
      if (!previous) throw new ContratoError("CONTRATO_NAO_ENCONTRADO");
      if (previous.ativo === ativo)
        throw new ContratoError("CONTRATO_TRANSICAO_INVALIDA");
      const codigo = ativo
        ? data.codigo === undefined
          ? previous.codigo
          : data.codigo
        : undefined;
      if (ativo && codigo)
        await transaction.acquireLocks([`contrato:codigo:${codigo}`]);
      const activeByCode =
        ativo && codigo ? await transaction.findActiveByCode(codigo) : null;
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
          ...(codigo !== undefined && codigo !== previous.codigo
            ? ["codigo"]
            : []),
        ],
        action,
      });
      return next;
    });
  }
}

function includeHistoricalReference(
  references: Array<{ id: string; nome: string }>,
  responsible: { id: string; nome: string } | null,
) {
  if (!responsible) return references;
  return references.some(({ id }) => id === responsible.id)
    ? references
    : [...references, responsible].sort((left, right) =>
        left.nome.localeCompare(right.nome, "pt-BR"),
      );
}

function classifyItems(
  items: ContratoListRecord[],
  referencia: Date,
): ClassifiedContratoListRecord[] {
  return items.map((item) => ({
    ...item,
    vigencia: classifyContratoVigencia({
      dtInicioVigCont: item.dtInicioVigCont,
      dtEncVigCont: item.dtEncVigCont,
      referencia,
    }),
  }));
}

function contratoAuditData(contrato: {
  codigo: string | null;
  estadoId: string | null;
  contrato: string | null;
  nomeFantasia: string | null;
  gestorId: string | null;
  diretorId: string | null;
  clienteId: string | null;
  dtInicioCont: Date | null;
  dtInicioVigCont: Date | null;
  dtEncExec: Date | null;
  dtEncVigCont: Date | null;
  situacao: string;
  reajusteDisp: boolean | null;
  adtRecomendado: boolean | null;
  valorContratual: { toString(): string } | null;
  saldoEstimado: { toString(): string } | null;
  percExecutado: { toString(): string } | null;
  garantias: Array<{
    id: string;
    posicao: number;
    tpGarantia: string | null;
    valorGarantia: { toString(): string } | null;
    vigGarantia: Date | null;
  }>;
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
    dtInicioCont: contrato.dtInicioCont?.toISOString() ?? null,
    dtInicioVigCont: contrato.dtInicioVigCont?.toISOString() ?? null,
    dtEncExec: contrato.dtEncExec?.toISOString() ?? null,
    dtEncVigCont: contrato.dtEncVigCont?.toISOString() ?? null,
    situacao: contrato.situacao,
    reajusteDisp: contrato.reajusteDisp,
    adtRecomendado: contrato.adtRecomendado,
    valorContratual: contrato.valorContratual?.toString() ?? null,
    saldoEstimado: contrato.saldoEstimado?.toString() ?? null,
    percExecutado: contrato.percExecutado?.toString() ?? null,
    garantias: contrato.garantias.map((item) => ({
      id: item.id,
      posicao: item.posicao,
      tpGarantia: item.tpGarantia,
      valorGarantia: item.valorGarantia?.toString() ?? null,
      vigGarantia: item.vigGarantia?.toISOString() ?? null,
    })),
    obs: contrato.obs,
    ativo: contrato.ativo,
    versao: contrato.versao,
  };
}
