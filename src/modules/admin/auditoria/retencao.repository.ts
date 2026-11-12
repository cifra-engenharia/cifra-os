import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { AUDITORIA_CONFIGURACAO_CHAVES as keys } from "../configuracoes/auditoria-policy";
import type { RetencaoHistory } from "./retencao.service";

/** Caller owns a RepeatableRead transaction shared with the event query.
 * Never read a paginated subset of the policy history. */
export async function readRetencaoHistory(
  tx: Pick<Prisma.TransactionClient, "configuracao" | "auditoria">,
): Promise<RetencaoHistory> {
  const configuracoes = await tx.configuracao.findMany({
    where: { chave: { in: Object.values(keys) } },
    select: { id: true, chave: true, valor: true, versao: true },
  });
  const eventos = await tx.auditoria.findMany({
    where: {
      modulo: "ADMIN",
      entidade: "CONFIGURACAO",
      entidadeId: { in: configuracoes.map((r) => r.id) },
    },
    select: {
      entidadeId: true,
      requestId: true,
      usuarioId: true,
      acao: true,
      versaoEntidade: true,
      createdAt: true,
      dadosAnteriores: true,
      dadosNovos: true,
    },
  });
  return { configuracoes, eventos };
}
