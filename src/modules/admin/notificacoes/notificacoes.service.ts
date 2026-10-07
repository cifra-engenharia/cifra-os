import "server-only";

import { z } from "zod";
import {
  notificacaoActionSchema,
  notificacaoContextSchema,
  notificacaoCreateSchema,
  notificacaoListSchema,
} from "./notificacoes.schemas";
import type {
  NotificacaoRepository,
  NotificacaoTransaction,
} from "./notificacoes.repository";

export class NotificacaoError extends Error {
  constructor(
    readonly code:
      | "NOTIFICACAO_ENTRADA_INVALIDA"
      | "NOTIFICACAO_NAO_ENCONTRADA"
      | "NOTIFICACAO_NAO_LIDA",
  ) {
    super(
      code === "NOTIFICACAO_ENTRADA_INVALIDA"
        ? "Dados da notificação inválidos."
        : "Não foi possível concluir a operação da notificação.",
    );
    this.name = "NotificacaoError";
  }
}
function parse<T>(schema: z.ZodType<T>, raw: unknown): T {
  const result = schema.safeParse(raw);
  if (!result.success)
    throw new NotificacaoError("NOTIFICACAO_ENTRADA_INVALIDA");
  return result.data;
}
export class NotificacaoService {
  constructor(
    private readonly repository: NotificacaoRepository,
    private readonly authorize: () => Promise<{ usuarioId: string }>,
  ) {}

  /** Server-only contract. Producers must authorize their source operation and
   * provide trusted recipient/context and sanitized text, never credentials.
   * An existing transaction may be supplied to keep source and notification atomic. */
  async criar(
    raw: unknown,
    rawContext: { requestId: string; actorId: string | null },
    transaction?: NotificacaoTransaction,
  ) {
    const input = parse(notificacaoCreateSchema, raw);
    const context = parse(notificacaoContextSchema, rawContext);
    const operation = async (tx: NotificacaoTransaction) => {
      const after = await tx.create(input);
      await tx.audit({ before: null, after, ...context });
      return after;
    };
    return transaction
      ? operation(transaction)
      : this.repository.withTransaction(operation);
  }
  async listar(raw: unknown) {
    const user = await this.authorize();
    const filters = parse(notificacaoListSchema, raw);
    const result = await this.repository.list({
      ...filters,
      destinatarioId: user.usuarioId,
      pageSize: 20,
    });
    const totalPages = Math.max(1, Math.ceil(result.total / 20));
    return {
      ...result,
      pagina: Math.min(filters.pagina, totalPages),
      totalPages,
      filters,
    };
  }
  async contarNovas() {
    const user = await this.authorize();
    return this.repository.countNew(user.usuarioId);
  }
  async alterar(
    rawId: string,
    raw: unknown,
    rawContext: { requestId: string },
  ) {
    const user = await this.authorize();
    const id = parse(z.uuid(), rawId);
    const input = parse(notificacaoActionSchema, raw);
    const requestId = parse(z.uuid(), rawContext.requestId);
    return this.repository.withTransaction(async (tx) => {
      const before = await tx.findForUpdate(id, user.usuarioId);
      if (!before) throw new NotificacaoError("NOTIFICACAO_NAO_ENCONTRADA");
      if (input.acao === "ARQUIVAR" && before.status === "NOVA")
        throw new NotificacaoError("NOTIFICACAO_NAO_LIDA");
      // Repeated reads and stale reads after archive must never regress state.
      if (
        before.status === "ARQUIVADA" ||
        (input.acao === "LER" && before.status === "LIDA")
      )
        return before;
      const now = new Date();
      const after = await tx.update(id, user.usuarioId, {
        status: input.acao === "LER" ? "LIDA" : "ARQUIVADA",
        lidaEm: before.lidaEm ?? now,
        arquivadaEm:
          input.acao === "ARQUIVAR"
            ? new Date(Math.max(now.getTime(), before.lidaEm!.getTime()))
            : null,
      });
      await tx.audit({ before, after, actorId: user.usuarioId, requestId });
      return after;
    });
  }
}
