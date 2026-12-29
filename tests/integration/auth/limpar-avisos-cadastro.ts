import { prismaTest } from "@/core/database/prisma-test";

export async function limparAvisosCadastro(ids: string[]) {
  if (!ids.length) return;
  await prismaTest.$transaction(async (tx) => {
    const eventos = await tx.eventoNotificacao.findMany({
      where: { tipo: "CADASTRO_CONFIRMADO", alvoId: { in: ids } },
      include: { destinatarios: true },
    });
    const eventoId = { in: eventos.map((e) => e.id) };
    const avisos = eventos.flatMap((e) =>
      e.destinatarios.flatMap((d) =>
        d.notificacaoId ? [d.notificacaoId] : [],
      ),
    );
    await tx.entregaNotificacao.deleteMany({
      where: { destinatario: { eventoId } },
    });
    await tx.destinatarioEventoNotificacao.deleteMany({ where: { eventoId } });
    await tx.notificacao.deleteMany({ where: { id: { in: avisos } } });
    await tx.eventoNotificacao.deleteMany({ where: { id: eventoId } });
    await tx.auditoria.deleteMany({
      where: { entidadeId: { in: [...eventoId.in, ...avisos] } },
    });
  });
}
