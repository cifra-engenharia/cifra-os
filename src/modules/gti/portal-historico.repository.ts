import "server-only";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import {
  detalharEvento,
  nomeNoHistorico,
  perfisDoEvento,
  tamanhoPaginaHistorico,
} from "./portal-historico.service";

export class PortalHistoricoRepository {
  constructor(private readonly db: Pick<PrismaClient, "$transaction">) {}

  consultar(portalId: string, paginaSolicitada: number) {
    const where = { modulo: "GTI", entidade: "PORTAL", entidadeId: portalId };
    return this.db.$transaction(
      async (tx) => {
        const portal = await tx.portal.findUnique({
          where: { id: portalId },
          select: { id: true, nome: true },
        });
        if (!portal) return null;

        const total = await tx.auditoria.count({ where });
        const paginas = Math.max(1, Math.ceil(total / tamanhoPaginaHistorico));
        const pagina = Math.min(paginaSolicitada, paginas);
        const eventos = await tx.auditoria.findMany({
          where,
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          skip: (pagina - 1) * tamanhoPaginaHistorico,
          take: tamanhoPaginaHistorico,
          select: {
            id: true,
            acao: true,
            createdAt: true,
            usuarioId: true,
            usuarioIncorporadoEmail: true,
            requestId: true,
            versaoEntidade: true,
            camposAlterados: true,
            dadosAnteriores: true,
            dadosNovos: true,
            usuario: {
              select: { email: true, funcionario: { select: { nome: true } } },
            },
          },
        });
        const ids = [...new Set(eventos.flatMap(perfisDoEvento))];
        const perfis = ids.length
          ? await tx.perfil.findMany({
              where: { id: { in: ids } },
              select: { id: true, nome: true },
            })
          : [];
        const nomes = new Map(perfis.map(({ id, nome }) => [id, nome]));
        return {
          portal: { id: portal.id, nome: nomeNoHistorico(portal.nome) },
          pagina,
          paginas,
          total,
          eventos: eventos.map((evento) => {
            const nome = evento.usuario?.funcionario?.nome;
            return {
              id: evento.id,
              data: evento.createdAt,
              executor: nome
                ? nomeNoHistorico(nome)
                : (evento.usuarioIncorporadoEmail ? evento.usuario?.email : null) ??
                  evento.usuarioId,
              incorporado: evento.usuarioIncorporadoEmail,
              correlacao:
                evento.requestId === null
                  ? null
                  : nomeNoHistorico(evento.requestId),
              versao: evento.versaoEntidade,
              ...detalharEvento(evento, nomes),
            };
          }),
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }
}
