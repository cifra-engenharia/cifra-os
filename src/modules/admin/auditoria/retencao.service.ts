import "server-only";
import { z } from "zod";
import { AUDITORIA_CONFIGURACAO_CHAVES as keys } from "../configuracoes/auditoria-policy";

export type RetencaoHistory = {
  configuracoes: Array<{
    id: string;
    chave: string;
    valor: unknown;
    versao: number;
  }>;
  eventos: Array<{
    entidadeId: string;
    requestId: string | null;
    usuarioId: string | null;
    acao: string;
    versaoEntidade: number | null;
    createdAt: Date;
    dadosAnteriores: unknown;
    dadosNovos: unknown;
  }>;
};
export type RetencaoClassificacao = {
  meses: number;
  expiraEm: Date | null;
  situacao: "INDEFINIDA" | "VIGENTE" | "EXPIRADA";
};
type Decision = { meses: number; alcance: string; desde: number };
const months = z.number().int().min(0).max(120);
const scope = z.enum(["NOVOS_REGISTROS", "RETROATIVO"]);
const snapshot = z.object({ valor: z.union([months, scope]) });

export class RetencaoHistoryError extends Error {
  readonly code = "AUDITORIA_RETENCAO_HISTORICO_INVALIDO";
  constructor() {
    super("Histórico de retenção inválido.");
  }
}

/** Internal server-only calculation. The caller must authorize the source read.
 * History and source events must come from the same database snapshot. */
export class AuditoriaRetencaoService {
  private readonly decisions: Decision[];

  constructor(history: RetencaoHistory) {
    try {
      this.decisions = reconstruct(history);
    } catch {
      throw new RetencaoHistoryError();
    }
  }

  classify<T extends { modulo: string; createdAt: Date }>(
    event: T,
    now: Date,
  ): T & { retencao?: RetencaoClassificacao } {
    if (event.modulo !== "ADMIN") return event;
    if (!Number.isFinite(+event.createdAt) || !Number.isFinite(+now)) {
      throw new Error("Data de classificação inválida.");
    }
    let meses = 0;
    for (const decision of this.decisions) {
      if (
        decision.alcance === "RETROATIVO" ||
        +event.createdAt >= decision.desde
      ) {
        meses = decision.meses;
      }
    }
    let expiraEm: Date | null = null;
    if (meses) {
      expiraEm = new Date(event.createdAt);
      const day = expiraEm.getUTCDate();
      expiraEm.setUTCDate(1);
      expiraEm.setUTCMonth(expiraEm.getUTCMonth() + meses);
      const end = new Date(expiraEm);
      end.setUTCMonth(end.getUTCMonth() + 1, 0);
      expiraEm.setUTCDate(Math.min(day, end.getUTCDate()));
    }
    return {
      ...event,
      retencao: {
        meses,
        expiraEm,
        situacao:
          expiraEm === null
            ? "INDEFINIDA"
            : +now >= +expiraEm
              ? "EXPIRADA"
              : "VIGENTE",
      },
    };
  }
}

function reconstruct({ configuracoes, eventos }: RetencaoHistory): Decision[] {
  if (!configuracoes.length && !eventos.length) return [];
  const records = Object.values(keys).map((key) =>
    configuracoes.find((r) => r.chave === key),
  );
  if (
    configuracoes.length !== 2 ||
    records.some((r) => !r) ||
    records[0]!.id === records[1]!.id
  )
    throw new RetencaoHistoryError();
  const version = records[0]!.versao;
  if (
    !Number.isSafeInteger(version) ||
    version < 1 ||
    records[1]!.versao !== version ||
    eventos.length !== version * 2
  )
    throw new RetencaoHistoryError();
  const byVersion = new Map<number, typeof eventos>();
  for (const event of eventos) {
    if (
      !Number.isSafeInteger(event.versaoEntidade) ||
      event.versaoEntidade! < 1 ||
      event.versaoEntidade! > version
    )
      throw new RetencaoHistoryError();
    const pair = byVersion.get(event.versaoEntidade!) ?? [];
    pair.push(event);
    byVersion.set(event.versaoEntidade!, pair);
  }
  let previous: Array<number | string> = [0, "NOVOS_REGISTROS"];
  const decisions: Decision[] = [];
  for (let v = 1; v <= version; v++) {
    const pair = byVersion.get(v) ?? [];
    const ordered = records.map((r) =>
      pair.find((e) => e.entidadeId === r!.id),
    );
    if (pair.length !== 2 || ordered.some((e) => !e))
      throw new RetencaoHistoryError();
    const [prazo, alcance] = ordered as [
      (typeof eventos)[number],
      (typeof eventos)[number],
    ];
    if (
      !prazo.requestId ||
      prazo.requestId !== alcance.requestId ||
      prazo.usuarioId !== alcance.usuarioId
    )
      throw new RetencaoHistoryError();
    const next = ordered.map((event, i) => {
      if (
        event!.acao !== (v === 1 ? "CRIACAO" : "ATUALIZACAO") ||
        !Number.isFinite(+event!.createdAt) ||
        snapshot.parse(event!.dadosAnteriores).valor !== previous[i]
      )
        throw new RetencaoHistoryError();
      const value = snapshot.parse(event!.dadosNovos).valor;
      return i === 0 ? months.parse(value) : scope.parse(value);
    });
    decisions.push({
      meses: next[0] as number,
      alcance: next[1] as string,
      desde: Math.max(+prazo.createdAt, +alcance.createdAt),
    });
    previous = next;
  }
  if (records.some((r, i) => r!.valor !== previous[i]))
    throw new RetencaoHistoryError();
  return decisions;
}
