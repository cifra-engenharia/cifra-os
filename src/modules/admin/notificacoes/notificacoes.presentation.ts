import type { NotificacaoRecord } from "./notificacoes.repository";
export function presentNotificacao(record: NotificacaoRecord) {
  return {
    id: record.id,
    titulo: record.titulo,
    conteudo: record.conteudo,
    status: record.status,
    criticidade: record.criticidade,
    createdAt: record.createdAt.toISOString(),
    lidaEm: record.lidaEm?.toISOString() ?? null,
    arquivadaEm: record.arquivadaEm?.toISOString() ?? null,
  };
}
export type NotificacaoData = ReturnType<typeof presentNotificacao>;
