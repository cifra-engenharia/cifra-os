import type {
  AlteracaoEmailUsuario,
  TipoUsuario,
} from "@/generated/prisma/client";

export type EmailOperation = AlteracaoEmailUsuario;
export type EmailUser = {
  id: string;
  authUserId: string;
  email: string;
  tipoUsuario: TipoUsuario;
  versao: number;
  bloqueioTecnicoEmail: boolean;
};
export type PrepareEmailOperation = {
  operacaoId: string;
  usuarioId: string;
  authUserId: string;
  executorId: string;
  requestId: string;
  emailAnterior: string;
  emailNovo: string;
  versao: number;
};
export type EmailAttempt =
  "tentativasAuth" | "tentativasBanco" | "tentativasCompensacao";
export type EmailOutcome =
  "CONCLUIDA" | "FALHA_AUTH" | "COMPENSADA" | "INCONSISTENTE";
export interface UsuarioEmailRepository {
  withLock<T>(id: string, operation: () => Promise<T>): Promise<T>;
  user(id: string): Promise<EmailUser | null>;
  operation(id: string): Promise<EmailOperation | null>;
  pending(usuarioId: string): Promise<EmailOperation | null>;
  prepare(data: PrepareEmailOperation): Promise<EmailOperation>;
  attempt(id: string, field: EmailAttempt): Promise<EmailOperation>;
  compensating(id: string): Promise<void>;
  finish(id: string, outcome: EmailOutcome): Promise<void>;
}
export interface UsuarioEmailAuthGateway {
  email(authUserId: string): Promise<string>;
  update(authUserId: string, email: string): Promise<void>;
}
export class UsuarioEmailError extends Error {
  constructor(
    public readonly code:
      | "NAO_ENCONTRADO"
      | "CONTA_ADMIN"
      | "CONFLITO"
      | "BLOQUEADO"
      | "EMAIL_DUPLICADO"
      | "AUTH_FALHOU"
      | "COMPENSADA"
      | "INCONSISTENTE"
      | "EM_ANDAMENTO",
  ) {
    super(code);
  }
}
