export const actionClass =
  "inline-flex min-h-11 cursor-pointer items-center justify-center rounded-xl border border-border-strong bg-surface px-4 text-sm font-semibold text-foreground hover:bg-surface-strong focus-visible:outline-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-50";
export const labels: Record<string, string> = {
  ABERTA: "Aberta",
  EM_ANALISE: "Em análise",
  RESOLVIDA: "Resolvida",
  CANCELADA: "Cancelada",
  BAIXA: "Baixa",
  MEDIA: "Média",
  ALTA: "Alta",
  CRITICA: "Crítica",
  CRIACAO: "Criação",
  RECORRENCIA: "Ocorrência",
  ATUALIZACAO: "Atualização",
  ATRIBUICAO: "Atribuição",
  COMENTARIO: "Comentário",
  RESOLUCAO: "Resolução",
  REABERTURA: "Reabertura manual",
};
export function formatDate(value: string | null) {
  return value
    ? new Intl.DateTimeFormat("pt-BR", {
        dateStyle: "short",
        timeStyle: "short",
      }).format(new Date(value))
    : "Sem ocorrência";
}
