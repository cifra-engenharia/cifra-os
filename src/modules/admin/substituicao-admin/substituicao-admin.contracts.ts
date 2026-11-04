import type { SessionClaims } from "@/modules/auth/session/session-auth.gateway";

export const OPEN_TRANSFER = [
  "PREPARADA",
  "PRONTA",
  "CONFIRMANDO",
  "CANCELANDO",
  "EXPIRANDO",
] as const;
export type TransferStatus =
  (typeof OPEN_TRANSFER)[number] | "CONCLUIDA" | "CANCELADA" | "EXPIRADA";
export type TransferAttempt =
  "tentativasCriacao" | "tentativasSenha" | "tentativasExclusao";
export type AdminTransfer = {
  id: string;
  adminOrigemId: string;
  email: string;
  authUserId: string;
  status: TransferStatus;
  expiraEm: Date;
  createdAt: Date;
  versao: number;
  geracao: number;
  senhaHmac: string | null;
  credencialExpiraEm: Date | null;
  credencialUsadaEm: Date | null;
  tentativasFalhas: number;
  tentativasCriacao: number;
  tentativasSenha: number;
  tentativasExclusao: number;
  identidadeConfirmada: boolean;
  criacaoIncerta: boolean;
  senhaDefinidaEm: Date | null;
  senhaTentativaId: string | null;
  senhaIncerta: boolean;
  confirmacaoSessionId: string | null;
  sucessorId: string | null;
  execucaoId: string | null;
  reservaAte: Date | null;
  inconsistente: boolean;
  requestId: string;
};
export type CandidateSession = {
  sessionId: string;
  operacaoId: string;
  authUserId: string;
  geracao: number;
  iniciadaEm: Date;
  ultimaAtividadeEm: Date;
  timeoutInatividadeMinutos: number;
  duracaoMaximaHoras: number;
};
export type TransferAudit =
  | "CRIACAO"
  | "EMISSAO"
  | "USO"
  | "TENTATIVA_FALHA"
  | "INVALIDACAO"
  | "EXPIRACAO"
  | "SUBSTITUICAO_ADMIN"
  | "FALHA";
export interface AdminTransferTransaction {
  reconciliationPending(id: string): Promise<boolean>;
  currentAdmin(id: string): Promise<boolean>;
  find(id: string): Promise<AdminTransfer | null>;
  latest(adminId: string): Promise<AdminTransfer | null>;
  byEmail(email: string): Promise<AdminTransfer | null>;
  emailOccupied(email: string): Promise<boolean>;
  create(op: AdminTransfer): Promise<void>;
  save(op: AdminTransfer): Promise<void>;
  revokeCandidates(id: string): Promise<void>;
  session(id: string): Promise<CandidateSession | null>;
  saveSession(session: CandidateSession): Promise<void>;
  countAttempts(
    ipHmac: string,
    identityHmac: string,
    since: Date,
  ): Promise<{ ip: number; identity: number }>;
  recordAttempt(ipHmac: string, identityHmac: string, at: Date): Promise<void>;
  audit(
    op: AdminTransfer,
    action: TransferAudit,
    actorId: string | null,
  ): Promise<void>;
  critical(op: AdminTransfer): Promise<void>;
  replace(op: AdminTransfer, now: Date): Promise<string>;
}
export interface AdminTransferRepository {
  transaction<T>(
    work: (tx: AdminTransferTransaction) => Promise<T>,
  ): Promise<T>;
}
export type TransferIdentity = {
  id: string;
  email: string;
  operacaoId: string | null;
  senhaTentativaId: string | null;
};
export interface AdminTransferAuthGateway {
  identity(id: string): Promise<TransferIdentity | null>;
  create(op: Pick<AdminTransfer, "id" | "email" | "authUserId">): Promise<void>;
  password(
    id: string,
    password: string,
    context: { operacaoId: string; tentativaId: string },
  ): Promise<void>;
  delete(id: string): Promise<void>;
}
export interface AdminTransferPolicy {
  getTemporaryPasswordPolicy(): Promise<{
    validadeMinutos: number;
    tentativasMaximas: number;
  }>;
  getSessionPolicy(): Promise<{
    timeoutInatividadeMinutos: number;
    duracaoMaximaHoras: number;
  }>;
  validatePassword(password: string): Promise<void>;
}
export type CandidateIdentity = {
  operacaoId: string;
  geracao: number;
  authUserId: string;
  email: string;
};
export type CandidateAccess = {
  status: "CANDIDATURA_ADMIN";
  operacaoId: string;
  sessionId: string;
  versao: number;
  email: string;
  expiraEm: Date;
};
export type CandidateResolver = {
  resolve(claims: SessionClaims): Promise<CandidateAccess | null>;
};
export class AdminTransferError extends Error {
  constructor(
    public readonly code:
      | "INVALIDO"
      | "NEGADO"
      | "CONFLITO"
      | "EM_ANDAMENTO"
      | "EMAIL_OCUPADO"
      | "AUTH_FALHOU"
      | "EXPIRADA"
      | "LIMITE" = "INVALIDO",
  ) {
    super(
      "Não foi possível concluir a substituição. Atualize a situação e tente novamente.",
    );
    this.name = "AdminTransferError";
  }
}
/** Only a received, definitive provider rejection permits another create. */
export class AdminTransferAuthRejection extends AdminTransferError {}
