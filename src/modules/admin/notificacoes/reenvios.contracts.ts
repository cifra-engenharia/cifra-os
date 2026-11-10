import type { EntregaFilters, ReenvioInput } from "./reenvios.schemas";
export class ReenvioError extends Error {
  constructor(
    public readonly code: "NAO_ENCONTRADA" | "CONFLITO" | "CONFERENCIA",
  ) {
    super(code);
  }
}
export type AutorizacaoReenvio = {
  id: string;
  entregaId: string;
  executorId: string;
  numero: number;
  conferencia: string;
  aceitaRisco: boolean;
  requestId: string;
  createdAt: Date;
  resultado: string | null;
  finalizadaEm: Date | null;
};
export type EntregaOperacional = {
  id: string;
  status: string;
  resultado: string | null;
  tentativas: number;
  tentativasManuais: number;
  maxTentativas: number;
  pendenciaId: string | null;
  destinatario: string;
  canal: string;
  evento: string;
  createdAt: string;
};
export type EntregaDetalhe = EntregaOperacional & {
  historico: {
    numero: number;
    iniciadaEm: string;
    finalizadaEm: string | null;
    resultado: string | null;
  }[];
  reenvios: (Omit<
    AutorizacaoReenvio,
    "createdAt" | "finalizadaEm" | "requestId"
  > & { createdAt: string; finalizadaEm: string | null })[];
};
export type EntregaPage = {
  items: EntregaOperacional[];
  total: number;
  pagina: number;
  totalPages: number;
};
export interface ReenvioTransaction {
  read(): Promise<{
    id: string;
    status: string;
    resultado: string | null;
    tentativas: number;
    destinatario: { canal: string; email: string | null };
  } | null>;
  existing(id: string): Promise<AutorizacaoReenvio | null>;
  schedule(data: {
    id: string;
    entregaId: string;
    executorId: string;
    numero: number;
    conferencia: string;
    aceitaRisco: boolean;
    requestId: string;
  }): Promise<AutorizacaoReenvio>;
}
export interface ReenvioRepository {
  withEntrega<T>(
    id: string,
    chave: string,
    fn: (tx: ReenvioTransaction) => Promise<T>,
  ): Promise<T>;
  list(filters: EntregaFilters): Promise<EntregaPage>;
  detail(id: string): Promise<EntregaDetalhe | null>;
}
export function sameRequest(
  saved: AutorizacaoReenvio,
  input: ReenvioInput,
  entregaId: string,
  executorId: string,
) {
  return (
    saved.entregaId === entregaId &&
    saved.executorId === executorId &&
    saved.numero === input.ultimaTentativa + 1 &&
    saved.conferencia === input.conferencia &&
    saved.aceitaRisco === input.aceitaRisco
  );
}
