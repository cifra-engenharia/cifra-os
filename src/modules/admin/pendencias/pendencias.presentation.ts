import type { PendenciaDetail, PendenciaRecord } from "./pendencias.repository";

export function presentPendencia(item: PendenciaRecord) {
  return {
    id: item.id,
    modulo: item.modulo,
    tipo: item.tipo,
    origem: item.origem,
    status: item.status,
    prioridade: item.prioridade,
    descricao: item.descricao,
    responsavelId: item.responsavelId,
    anteriorId: item.anteriorId,
    descricaoResolucao: item.descricaoResolucao,
    contadorRecorrencia: item.contadorRecorrencia,
    primeiraOcorrenciaEm: item.primeiraOcorrenciaEm?.toISOString() ?? null,
    ultimaOcorrenciaEm: item.ultimaOcorrenciaEm?.toISOString() ?? null,
    createdAt: item.createdAt.toISOString(),
    versao: item.versao,
  };
}
export function presentPendenciaDetail(item: PendenciaDetail) {
  return {
    ...presentPendencia(item),
    seguinteId: item.seguinte?.id ?? null,
    responsavel: item.responsavel
      ? {
          id: item.responsavel.id,
          nome: item.responsavel.funcionario?.nome ?? item.responsavel.email,
        }
      : null,
    historico: item.historico.map((event) => ({
      id: event.id,
      acao: event.acao,
      versao: event.versao,
      autorId: event.autorId ?? event.usuarioId,
      ...(event.usuarioIncorporadoEmail ? { incorporado: event.usuarioIncorporadoEmail } : {}),
      autor:
        event.usuario?.funcionario?.nome ??
        event.usuario?.email ??
        (event.autorId ? "Usuário removido" : "Sistema"),
      createdAt: event.createdAt.toISOString(),
      ocorridoEm: event.ocorridoEm?.toISOString() ?? null,
      conteudo: event.conteudo,
      descricaoOcorrencia: event.descricaoOcorrencia,
      dadosAnteriores: event.dadosAnteriores,
      dadosNovos: event.dadosNovos,
    })),
  };
}
export type PendenciaData = ReturnType<typeof presentPendencia>;
export type PendenciaDetailData = ReturnType<typeof presentPendenciaDetail>;
