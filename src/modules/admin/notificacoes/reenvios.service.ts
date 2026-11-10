import "server-only";
import { z } from "zod";
import {
  ReenvioError,
  sameRequest,
  type ReenvioRepository,
} from "./reenvios.contracts";
import {
  entregaListSchema,
  reenvioSchema,
  resultadoIncerto,
} from "./reenvios.schemas";
export class ReenvioService {
  constructor(
    private readonly repository: ReenvioRepository,
    private readonly authorize: () => Promise<{ usuarioId: string }>,
  ) {}
  async list(input: unknown) {
    await this.authorize();
    return this.repository.list(entregaListSchema.parse(input));
  }
  async detail(id: string) {
    await this.authorize();
    const result = await this.repository.detail(
      z.uuid().parse(id).toLowerCase(),
    );
    if (!result) throw new ReenvioError("NAO_ENCONTRADA");
    return result;
  }
  async schedule(id: string, raw: unknown, requestId: string) {
    const actor = await this.authorize();
    const entregaId = z.uuid().parse(id).toLowerCase();
    const input = reenvioSchema.parse(raw);
    z.uuid().parse(requestId);
    return this.repository.withEntrega(entregaId, input.id, async (tx) => {
      const existing = await tx.existing(input.id);
      if (existing) {
        if (!sameRequest(existing, input, entregaId, actor.usuarioId))
          throw new ReenvioError("CONFLITO");
        return existing;
      }
      const item = await tx.read();
      if (!item) throw new ReenvioError("NAO_ENCONTRADA");
      if (
        item.status !== "FALHA" ||
        item.tentativas !== input.ultimaTentativa ||
        item.destinatario.canal !== "EMAIL" ||
        !item.destinatario.email
      )
        throw new ReenvioError("CONFLITO");
      if (
        resultadoIncerto(item.resultado) &&
        (!input.aceitaRisco || !input.conferencia)
      )
        throw new ReenvioError("CONFERENCIA");
      return tx.schedule({
        id: input.id,
        entregaId,
        executorId: actor.usuarioId,
        numero: item.tentativas + 1,
        conferencia: input.conferencia,
        aceitaRisco: input.aceitaRisco,
        requestId,
      });
    });
  }
}
