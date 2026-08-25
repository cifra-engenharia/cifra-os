import {
  formatFaixaInterval,
  validateVigenciaConfiguration,
} from "./vigencia.configuration";
import { VigenciaError } from "./vigencia.errors";
import type {
  FaixaVigenciaFields,
  FaixaVigenciaRecord,
  VigenciaRepository,
} from "./vigencia.repository";
import {
  createFaixaVigenciaSchema,
  inactivateFaixaVigenciaSchema,
  reorderFaixasVigenciaSchema,
  updateFaixaVigenciaSchema,
} from "./vigencia.schemas";

type WriteContext = { usuarioId: string; requestId: string };

export class VigenciaService {
  constructor(private readonly repository: VigenciaRepository) {}

  list(): Promise<FaixaVigenciaRecord[]> {
    return this.repository.list();
  }

  async getConfiguration() {
    const faixas = await this.repository.list();
    return {
      faixas,
      configuracao: validateVigenciaConfiguration(faixas),
    };
  }

  async requireValidConfiguration(): Promise<FaixaVigenciaRecord[]> {
    const { faixas, configuracao } = await this.getConfiguration();
    if (configuracao.status === "VAZIA") {
      throw new VigenciaError("VIGENCIA_CONFIGURACAO_VAZIA");
    }
    if (configuracao.status === "INVALIDA") {
      throw new VigenciaError("VIGENCIA_CONFIGURACAO_INVALIDA");
    }
    return faixas.filter((faixa) => faixa.ativo);
  }

  async create(input: unknown, context: WriteContext) {
    const data = createFaixaVigenciaSchema.parse(input);
    return this.repository.withTransaction(async (transaction) => {
      await transaction.acquireConfigurationLock();
      const faixas = await transaction.list();
      const active = faixas.filter((faixa) => faixa.ativo);
      ensureNoOverlap(active, data);
      const created = await transaction.create({
        ...data,
        ordem: Math.max(0, ...active.map((faixa) => faixa.ordem)) + 1,
      });
      await transaction.createAudit({
        faixaId: created.id,
        action: "CRIACAO",
        usuarioId: context.usuarioId,
        requestId: context.requestId,
        version: created.versao,
        next: faixaAuditData(created),
        changedFields: [
          "ordem",
          "diasMin",
          "diasMax",
          "statusVigencia",
          "semaforo",
          "ativo",
        ],
      });
      return created;
    });
  }

  async update(input: unknown, context: WriteContext) {
    const data = updateFaixaVigenciaSchema.parse(input);
    return this.repository.withTransaction(async (transaction) => {
      await transaction.acquireConfigurationLock();
      const current = await transaction.findById(data.id);
      if (!current) throw new VigenciaError("VIGENCIA_FAIXA_NAO_ENCONTRADA");
      if (!current.ativo) throw new VigenciaError("VIGENCIA_FAIXA_INATIVA");
      const faixas = await transaction.list();
      ensureNoOverlap(
        faixas.filter((faixa) => faixa.ativo && faixa.id !== current.id),
        data,
      );
      const changedFields = changedFieldsForUpdate(current, data);
      if (changedFields.length === 0) return current;

      const updated = await transaction.update(data);
      if (!updated) throw new VigenciaError("VIGENCIA_CONFLITO_VERSAO");
      await transaction.createAudit({
        faixaId: updated.id,
        action: "ATUALIZACAO",
        usuarioId: context.usuarioId,
        requestId: context.requestId,
        version: updated.versao,
        previous: faixaAuditData(current),
        next: faixaAuditData(updated),
        changedFields,
      });
      return updated;
    });
  }

  async inactivate(input: unknown, context: WriteContext) {
    const data = inactivateFaixaVigenciaSchema.parse(input);
    return this.repository.withTransaction(async (transaction) => {
      await transaction.acquireConfigurationLock();
      const current = await transaction.findById(data.id);
      if (!current) throw new VigenciaError("VIGENCIA_FAIXA_NAO_ENCONTRADA");
      if (!current.ativo) return current;

      const updated = await transaction.update({ ...data, ativo: false });
      if (!updated) throw new VigenciaError("VIGENCIA_CONFLITO_VERSAO");
      await transaction.createAudit({
        faixaId: updated.id,
        action: "INATIVACAO",
        usuarioId: context.usuarioId,
        requestId: context.requestId,
        version: updated.versao,
        previous: faixaAuditData(current),
        next: faixaAuditData(updated),
        changedFields: ["ativo"],
      });
      return updated;
    });
  }

  async reorder(input: unknown, context: WriteContext) {
    const data = reorderFaixasVigenciaSchema.parse(input);
    return this.repository.withTransaction(async (transaction) => {
      await transaction.acquireConfigurationLock();
      const current = (await transaction.list()).filter((faixa) => faixa.ativo);
      ensureSameVersionedSet(current, data.faixas);

      const desired = data.faixas.map((faixa, index) => ({
        ...faixa,
        ordem: index + 1,
      }));
      const previousById = new Map(current.map((faixa) => [faixa.id, faixa]));
      const changed = desired.filter(
        (faixa) => previousById.get(faixa.id)?.ordem !== faixa.ordem,
      );
      if (changed.length === 0) return current;

      const reordered = await transaction.reorder(desired);
      if (!reordered) throw new VigenciaError("VIGENCIA_CONFLITO_VERSAO");
      for (const next of reordered) {
        const previous = previousById.get(next.id);
        if (!previous || previous.ordem === next.ordem) continue;
        await transaction.createAudit({
          faixaId: next.id,
          action: "ATUALIZACAO",
          usuarioId: context.usuarioId,
          requestId: context.requestId,
          version: next.versao,
          previous: faixaAuditData(previous),
          next: faixaAuditData(next),
          changedFields: ["ordem"],
        });
      }
      return reordered;
    });
  }
}

function ensureNoOverlap(
  active: FaixaVigenciaRecord[],
  candidate: FaixaVigenciaFields,
) {
  const overlapping = active.find((faixa) => {
    const faixaMax = faixa.diasMax ?? Number.POSITIVE_INFINITY;
    const candidateMax = candidate.diasMax ?? Number.POSITIVE_INFINITY;
    return candidate.diasMin <= faixaMax && faixa.diasMin <= candidateMax;
  });
  if (overlapping) {
    throw new VigenciaError(
      "VIGENCIA_INTERVALO_SOBREPOSTO",
      `As faixas de ${formatFaixaInterval(overlapping)} e ${formatFaixaInterval(candidate)} dias estão sobrepostas.`,
    );
  }
}

function ensureSameVersionedSet(
  current: FaixaVigenciaRecord[],
  requested: Array<{ id: string; versao: number }>,
) {
  if (current.length !== requested.length) {
    throw new VigenciaError("VIGENCIA_REORDENACAO_INVALIDA");
  }
  const currentVersions = new Map(
    current.map((faixa) => [faixa.id, faixa.versao]),
  );
  if (
    requested.some((faixa) => currentVersions.get(faixa.id) !== faixa.versao) ||
    new Set(requested.map((faixa) => faixa.id)).size !== requested.length
  ) {
    throw new VigenciaError("VIGENCIA_REORDENACAO_INVALIDA");
  }
}

function changedFieldsForUpdate(
  current: FaixaVigenciaRecord,
  next: FaixaVigenciaFields,
) {
  return (["diasMin", "diasMax", "statusVigencia", "semaforo"] as const).filter(
    (field) => current[field] !== next[field],
  );
}

function faixaAuditData(faixa: FaixaVigenciaRecord) {
  return {
    ordem: faixa.ordem,
    diasMin: faixa.diasMin,
    diasMax: faixa.diasMax,
    statusVigencia: faixa.statusVigencia,
    semaforo: faixa.semaforo,
    ativo: faixa.ativo,
    versao: faixa.versao,
  };
}
