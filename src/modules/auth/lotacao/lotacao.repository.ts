import "server-only";

import type { PrismaClient } from "@/generated/prisma/client";
import type { UfLotacao } from "@/core/lotacao/estados";
import { attributedAudit } from "@/core/audit/audit-attribution.server";

export class LotacaoRepository {
  constructor(private readonly db: PrismaClient) {}

  async obter(usuarioId: string) {
    const usuario = await this.db.usuario.findUnique({
      where: { id: usuarioId },
      select: { ufLotacao: true },
    });
    return usuario?.ufLotacao ?? null;
  }

  async registrarInicial(usuarioId: string, ufLotacao: UfLotacao, requestId: string) {
    await this.db.$transaction(async (tx) => {
      const [usuario] = await tx.usuario.updateManyAndReturn({
        where: { id: usuarioId, tipoUsuario: "REGULAR", status: "ATIVO", ufLotacao: null },
        data: { ufLotacao, versao: { increment: 1 } },
        select: { versao: true },
      });
      if (!usuario) return;

      await tx.auditoria.create({
        data: await attributedAudit({
          modulo: "AUTH",
          entidade: "usuario",
          entidadeId: usuarioId,
          usuarioId,
          acao: "INFORMAR_LOTACAO",
          requestId,
          versaoEntidade: usuario.versao,
          dadosNovos: { uf_lotacao: ufLotacao },
          camposAlterados: ["uf_lotacao"],
        }),
      });
    });
  }
}
