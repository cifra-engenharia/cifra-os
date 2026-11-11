import "server-only";
import { z } from "zod";
import {
  AUDITORIA_CONFIGURACAO_CHAVES as keys,
  AUDITORIA_PRAZOS,
  type AuditoriaPolicy,
} from "./auditoria-policy";
import { CONFIGURACOES_CATALOGO } from "./configuracoes.catalog";
import { ConfiguracaoError } from "./configuracoes.errors";
import type {
  ConfiguracaoRecord,
  ConfiguracaoRepository,
} from "./configuracoes.repository";

const version = z
  .number()
  .int()
  .positive()
  .max(Number.MAX_SAFE_INTEGER)
  .nullable();
const inputSchema = z.object({
  prazo: z.enum([
    "INDEFINIDO",
    "1_ANO",
    "2_ANOS",
    "5_ANOS",
    "10_ANOS",
    "PERSONALIZADO",
  ]),
  meses: z.unknown().optional(),
  alcance: z.enum(["NOVOS_REGISTROS", "RETROATIVO"]).default("NOVOS_REGISTROS"),
  confirmada: z.unknown().optional(),
  versaoPrazo: version,
  versaoAlcance: version,
});

export class AuditoriaPolicyService {
  constructor(
    private readonly repository: ConfiguracaoRepository,
    private readonly authorize: (
      permission: string,
    ) => Promise<{ usuarioId: string }>,
  ) {}

  /** Internal server-side consumption. One statement supplies a consistent pair. */
  async read(): Promise<AuditoriaPolicy> {
    return present(await this.repository.findManyByKeys(Object.values(keys)));
  }

  async update(input: unknown, requestId: string): Promise<AuditoriaPolicy> {
    await this.authorize("admin.configuracoes.visualizar");
    const executor = await this.authorize("admin.configuracoes.editar");
    const parsed = inputSchema.safeParse(input);
    if (!parsed.success)
      throw new ConfiguracaoError("CONFIGURACAO_VALOR_INVALIDO");
    const data = parsed.data;
    const meses =
      data.prazo === "PERSONALIZADO"
        ? data.meses
        : AUDITORIA_PRAZOS.find((option) => option.valor === data.prazo)!.meses;
    if (
      typeof meses !== "number" ||
      !Number.isInteger(meses) ||
      meses > 120 ||
      meses < (data.prazo === "PERSONALIZADO" ? 1 : 0)
    ) {
      throw new ConfiguracaoError("CONFIGURACAO_VALOR_INVALIDO");
    }
    if (data.alcance === "RETROATIVO" && data.confirmada !== true) {
      throw new ConfiguracaoError("CONFIGURACAO_CONFIRMACAO_OBRIGATORIA");
    }
    return this.repository.withTransaction(async (tx) => {
      for (const key of Object.values(keys).sort()) await tx.acquireLock(key);
      const previous = await Promise.all(
        Object.values(keys).map((key) => tx.findByKey(key)),
      );
      const current = present(previous.filter((record) => record !== null));
      if (
        current.versaoPrazo !== data.versaoPrazo ||
        current.versaoAlcance !== data.versaoAlcance
      ) {
        throw new ConfiguracaoError("CONFIGURACAO_CONFLITO_VERSAO");
      }
      const saved: ConfiguracaoRecord[] = [];
      // Both versions advance, even for unchanged values, preserving each policy
      // decision (including a repeated confirmed retroactive request) as a pair.
      for (const [index, chave] of Object.values(keys).entries()) {
        const record = previous[index];
        const valor = chave === keys.meses ? meses : data.alcance;
        const result = record
          ? await tx.update({ chave, valor, versao: record.versao })
          : await tx.create({ chave, valor });
        if (!result)
          throw new ConfiguracaoError("CONFIGURACAO_CONFLITO_VERSAO");
        saved.push(result);
        await tx.createAudit({
          configuracaoId: result.id,
          action: record ? "ATUALIZACAO" : "CRIACAO",
          usuarioId: executor.usuarioId,
          requestId,
          version: result.versao,
          previous: {
            valor: chave === keys.meses ? current.meses : current.alcance,
          },
          next: { valor },
          criticidade: "NORMAL",
        });
      }
      return present(saved);
    });
  }
}

function present(records: ConfiguracaoRecord[]): AuditoriaPolicy {
  const prazo = records.find((record) => record.chave === keys.meses);
  const alcance = records.find((record) => record.chave === keys.alcance);
  try {
    return {
      meses: CONFIGURACOES_CATALOGO.parse(
        keys.meses,
        prazo?.valor ?? 0,
      ) as number,
      alcance: CONFIGURACOES_CATALOGO.parse(
        keys.alcance,
        alcance?.valor ?? "NOVOS_REGISTROS",
      ) as AuditoriaPolicy["alcance"],
      versaoPrazo: prazo?.versao ?? null,
      versaoAlcance: alcance?.versao ?? null,
    };
  } catch {
    throw new ConfiguracaoError("CONFIGURACAO_VALOR_INVALIDO");
  }
}
