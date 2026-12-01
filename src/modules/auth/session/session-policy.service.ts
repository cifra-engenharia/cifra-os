import { validateUuid } from "../cadastro-publico/services/validation";
import type { SessionClaims } from "./session-auth.gateway";
import type {
  ApplicationSessionRecord,
  InitialApplicationSession,
  SessionPolicyRepository,
} from "./session-policy.repository";

type SessionPolicyProvider = {
  getSessionPolicy(): Promise<{
    timeoutInatividadeMinutos: number;
    duracaoMaximaHoras: number;
  }>;
};

export class SessionPolicyError extends Error {
  constructor() {
    super("Sessão expirada ou inválida.");
    this.name = "SessionPolicyError";
  }
}

export class EnforceSessionPolicyService {
  constructor(
    private readonly repository: SessionPolicyRepository,
    private readonly policyProvider: SessionPolicyProvider,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(input: {
    claims: SessionClaims;
    usuarioId: string;
    iniciarSessao: boolean;
    email?: string;
  }): Promise<void> {
    const sessionId = this.sessionId(input.claims.session_id);
    const issuedAt = this.issuedAt(input.claims.iat);
    const currentTime = this.now();
    let session = await this.repository.find(sessionId);

    if (!session) {
      if (!input.iniciarSessao) throw new SessionPolicyError();
      const newSession: ApplicationSessionRecord = {
        ...(await this.initialSession(sessionId, issuedAt, currentTime)),
        usuarioId: input.usuarioId,
      };
      try {
        session = input.email
          ? await this.repository.create(newSession, input.email)
          : await this.repository.create(newSession);
      } catch {
        session = await this.repository.find(sessionId);
        if (!session) throw new SessionPolicyError();
      }
    }

    if (
      session.usuarioId !== input.usuarioId ||
      isExpired(session, currentTime)
    ) {
      throw new SessionPolicyError();
    }

    await this.repository.touch(sessionId, currentTime);
  }

  prepareInitialSession(
    claims: SessionClaims,
  ): Promise<InitialApplicationSession> {
    return this.initialSession(
      this.sessionId(claims.session_id),
      this.issuedAt(claims.iat),
      this.now(),
    );
  }

  private async initialSession(
    sessionId: string,
    iniciadaEm: Date,
    ultimaAtividadeEm: Date,
  ): Promise<InitialApplicationSession> {
    const policy = await this.policyProvider.getSessionPolicy();
    return { sessionId, iniciadaEm, ultimaAtividadeEm, ...policy };
  }

  private sessionId(value: unknown): string {
    if (typeof value !== "string") throw new SessionPolicyError();
    try {
      return validateUuid(value);
    } catch {
      throw new SessionPolicyError();
    }
  }

  private issuedAt(value: unknown): Date {
    if (
      typeof value !== "number" ||
      !Number.isSafeInteger(value) ||
      value <= 0
    ) {
      throw new SessionPolicyError();
    }
    const date = new Date(value * 1_000);
    if (Number.isNaN(date.getTime())) throw new SessionPolicyError();
    return date;
  }
}

function isExpired(session: ApplicationSessionRecord, now: Date): boolean {
  const idleExpiration =
    session.ultimaAtividadeEm.getTime() +
    session.timeoutInatividadeMinutos * 60 * 1_000;
  const absoluteExpiration =
    session.iniciadaEm.getTime() + session.duracaoMaximaHoras * 60 * 60 * 1_000;
  return now.getTime() >= idleExpiration || now.getTime() >= absoluteExpiration;
}
