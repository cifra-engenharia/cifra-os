export type SessionClaims = {
  sub?: unknown;
  email?: unknown;
  app_metadata?: unknown;
};

export type LoginCredentials = {
  email: string;
  senha: string;
};

export interface SessionAuthGateway {
  signInWithPassword(credentials: LoginCredentials): Promise<void>;
  getClaims(): Promise<SessionClaims | null>;
  signOutCurrent(): Promise<void>;
}

type SupabaseSessionClient = {
  auth: {
    signInWithPassword(credentials: {
      email: string;
      password: string;
    }): Promise<{ error: unknown }>;
    getClaims(): Promise<{
      data: { claims: SessionClaims } | null;
      error: unknown;
    }>;
    signOut(options: { scope: "local" }): Promise<{ error: unknown }>;
  };
};

export class SessionAuthOperationError extends Error {
  constructor() {
    super("Falha na operação de autenticação.");
    this.name = "SessionAuthOperationError";
  }
}

export class SupabaseSessionAuthGateway implements SessionAuthGateway {
  constructor(private readonly client: SupabaseSessionClient) {}

  async signInWithPassword(credentials: LoginCredentials): Promise<void> {
    const { error } = await this.client.auth.signInWithPassword({
      email: credentials.email,
      password: credentials.senha,
    });

    if (error) {
      throw new SessionAuthOperationError();
    }
  }

  async getClaims(): Promise<SessionClaims | null> {
    try {
      const { data, error } = await this.client.auth.getClaims();

      if (error || !data?.claims) {
        return null;
      }

      return data.claims;
    } catch {
      return null;
    }
  }

  async signOutCurrent(): Promise<void> {
    const { error } = await this.client.auth.signOut({ scope: "local" });

    if (error) {
      throw new SessionAuthOperationError();
    }
  }
}
