import {
  ConfiguracaoCatalogoError,
  type ConfiguracaoCatalogo,
  type ConfiguracaoDefinition,
  type ConfiguracaoValor,
} from "./configuracoes.catalog";
import { ConfiguracaoError } from "./configuracoes.errors";
import type {
  ConfiguracaoRecord,
  ConfiguracaoRepository,
} from "./configuracoes.repository";

import { isAuditoriaPolicyKey } from "./auditoria-policy";

type WriteContext = { usuarioId: string; requestId: string };

export type ConfiguracaoResult = ConfiguracaoDefinition & {
  valorAtual: ConfiguracaoValor;
  sobrescrita: boolean;
  versao: number | null;
};

export class ConfiguracaoService {
  constructor(
    private readonly catalogo: ConfiguracaoCatalogo<
      readonly ConfiguracaoDefinition[]
    >,
    private readonly repository: ConfiguracaoRepository,
    private readonly authorizeAdmin?: () => Promise<{ usuarioId: string }>,
  ) {}

  async list(): Promise<ConfiguracaoResult[]> {
    const definitions = this.catalogo.list();
    const persisted = await this.repository.findManyByKeys(
      definitions.map((definition) => definition.chave),
    );
    const persistedByKey = new Map(persisted.map((item) => [item.chave, item]));
    return definitions.map((definition) =>
      this.present(definition, persistedByKey.get(definition.chave) ?? null),
    );
  }

  async get(chave: string): Promise<ConfiguracaoResult> {
    const definition = this.requireDefinition(chave);
    const [persisted] = await this.repository.findManyByKeys([chave]);
    return this.present(definition, persisted ?? null);
  }

  async update(input: unknown, context: WriteContext) {
    const data = this.parseUpdate(input);
    if (isAuditoriaPolicyKey(data.chave)) {
      throw new ConfiguracaoError("CONFIGURACAO_EDICAO_CONJUNTA");
    }
    const definition = this.requireDefinition(data.chave);
    if (definition.somenteAdmin) {
      if (
        !this.authorizeAdmin ||
        (await this.authorizeAdmin()).usuarioId !== context.usuarioId
      ) {
        throw new ConfiguracaoError("CONFIGURACAO_ACESSO_NEGADO");
      }
    }
    if (definition.alteracaoCritica && !data.confirmada) {
      throw new ConfiguracaoError("CONFIGURACAO_CONFIRMACAO_OBRIGATORIA");
    }
    let value: ConfiguracaoValor;
    try {
      value = this.catalogo.parse(data.chave, data.valor);
    } catch (error) {
      if (error instanceof ConfiguracaoCatalogoError) {
        throw new ConfiguracaoError("CONFIGURACAO_VALOR_INVALIDO");
      }
      throw error;
    }

    return this.repository.withTransaction(async (transaction) => {
      const invariants = this.catalogo.invariantsFor(data.chave);
      const lockedKeys = [
        ...new Set([
          data.chave,
          ...invariants.flatMap((invariant) => invariant.chaves),
        ]),
      ].sort();
      for (const chave of lockedKeys) {
        await transaction.acquireLock(chave);
      }
      const current = await transaction.findByKey(data.chave);
      if (
        (current === null && data.versao !== null) ||
        (current !== null && current.versao !== data.versao)
      ) {
        throw new ConfiguracaoError("CONFIGURACAO_CONFLITO_VERSAO");
      }
      if (current?.valor === value) return this.present(definition, current);

      if (invariants.length > 0) {
        const effectiveValues = new Map<string, ConfiguracaoValor>();
        for (const chave of lockedKeys) {
          const relatedDefinition = this.requireDefinition(chave);
          const persisted =
            chave === data.chave ? current : await transaction.findByKey(chave);
          effectiveValues.set(
            chave,
            persisted
              ? this.catalogo.parse(chave, persisted.valor)
              : relatedDefinition.valorPadrao,
          );
        }
        effectiveValues.set(data.chave, value);
        try {
          for (const invariant of invariants) {
            invariant.validate(effectiveValues);
          }
        } catch (error) {
          if (error instanceof ConfiguracaoCatalogoError) {
            throw new ConfiguracaoError("CONFIGURACAO_VALOR_INVALIDO");
          }
          throw error;
        }
      }

      const saved = current
        ? await transaction.update({
            chave: data.chave,
            valor: value,
            versao: current.versao,
          })
        : await transaction.create({ chave: data.chave, valor: value });
      if (!saved) {
        throw new ConfiguracaoError("CONFIGURACAO_CONFLITO_VERSAO");
      }

      await transaction.createAudit({
        configuracaoId: saved.id,
        action: current ? "ATUALIZACAO" : "CRIACAO",
        usuarioId: context.usuarioId,
        requestId: context.requestId,
        version: saved.versao,
        previous: { valor: current?.valor ?? definition.valorPadrao },
        next: { valor: saved.valor },
        criticidade:
          definition.alteracaoCritica?.criticidadeAuditoria ?? "NORMAL",
      });
      return this.present(definition, saved);
    });
  }

  private requireDefinition(chave: string): ConfiguracaoDefinition {
    const definition = this.catalogo.find(chave);
    if (!definition) {
      throw new ConfiguracaoError("CONFIGURACAO_NAO_DEFINIDA");
    }
    return definition;
  }

  private parseUpdate(input: unknown): {
    chave: string;
    valor: unknown;
    versao: number | null;
    confirmada: boolean;
  } {
    if (!input || typeof input !== "object") {
      throw new ConfiguracaoError("CONFIGURACAO_VALOR_INVALIDO");
    }
    const candidate = input as Record<string, unknown>;
    if (
      typeof candidate.chave !== "string" ||
      !(
        candidate.versao === null ||
        (typeof candidate.versao === "number" &&
          Number.isSafeInteger(candidate.versao) &&
          candidate.versao > 0)
      )
    ) {
      throw new ConfiguracaoError("CONFIGURACAO_VALOR_INVALIDO");
    }
    return {
      chave: candidate.chave,
      valor: candidate.valor,
      versao: candidate.versao,
      confirmada: candidate.confirmada === true,
    };
  }

  private present(
    definition: ConfiguracaoDefinition,
    persisted: ConfiguracaoRecord | null,
  ): ConfiguracaoResult {
    let value: ConfiguracaoValor = definition.valorPadrao;
    if (persisted) {
      try {
        value = this.catalogo.parse(definition.chave, persisted.valor);
      } catch {
        throw new ConfiguracaoError("CONFIGURACAO_VALOR_INVALIDO");
      }
    }
    return {
      ...definition,
      valorAtual: value,
      sobrescrita: persisted !== null,
      versao: persisted?.versao ?? null,
    };
  }
}
