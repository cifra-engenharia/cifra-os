import type {
  EmailOperation,
  EmailUser,
} from "../usuarios/usuario-email.contracts";
import type { AdminTransfer } from "../substituicao-admin/substituicao-admin.contracts";

export type Origem = "EMAIL" | "SUBSTITUICAO";
export type Acao =
  "RESTAURAR_EMAIL" | "CONCLUIR_EMAIL" | "RETOMAR_SUBSTITUICAO";
export type Etapa = "CONSULTA" | "EMAIL" | "CRIACAO" | "EXCLUSAO";
export type Resultado = "CONCLUIDA" | "INVESTIGAR" | "FALHA" | "INCERTA";
export type Operacao =
  | { origem: "EMAIL"; registro: EmailOperation; usuario: EmailUser }
  | { origem: "SUBSTITUICAO"; registro: AdminTransfer };
export type Tentativa = {
  id: string;
  origem: Origem;
  operacaoId: string;
  acao: Acao;
  executorId: string;
  versao: number;
  requestId: string;
  etapa: Etapa;
  resultado: Resultado | null;
};
export type Entrada = Pick<
  Tentativa,
  "id" | "origem" | "operacaoId" | "acao" | "versao"
> & { confirmado: true };
export type Correcao =
  | { tipo: "PROVA_EMAIL" }
  | { tipo: "EMAIL"; email: string }
  | { tipo: "IDENTIDADE"; senhaConfirmada: boolean }
  | { tipo: "LIMPEZA" };
export interface ContextoReconciliacao {
  read(): Promise<Operacao>;
  attempt(id: string): Promise<Tentativa | null>;
  begin(input: Entrada, requestId: string): Promise<Tentativa>;
  step(attempt: Tentativa, etapa: Etapa): Promise<Tentativa>;
  finish(
    attempt: Tentativa,
    resultado: Resultado,
    correcao?: Correcao,
  ): Promise<Tentativa>;
  detect(): Promise<void>;
}
export interface ReconciliacaoRepository {
  list(
    pagina: number,
  ): Promise<
    Array<{ origem: Origem; id: string; email: string; status: string }>
  >;
  history(origem: Origem, id: string): Promise<Tentativa[]>;
  withOperation<T>(
    origem: Origem,
    id: string,
    actorId: string,
    work: (ctx: ContextoReconciliacao) => Promise<T>,
  ): Promise<T>;
}
export class ReconciliacaoError extends Error {
  constructor(
    public readonly code:
      "CONFLITO" | "NEGADO" | "NAO_ENCONTRADO" | "EM_ANDAMENTO",
  ) {
    super(
      "Não foi possível reconciliar. Confira a operação e tente novamente.",
    );
  }
}
