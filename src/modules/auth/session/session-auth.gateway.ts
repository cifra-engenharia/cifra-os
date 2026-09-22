export type SessionClaims = {
  sub?: unknown;
  email?: unknown;
  app_metadata?: unknown;
  session_id?: unknown;
  iat?: unknown;
};

export type LoginCredentials = {
  email: string;
  senha: string;
};

export interface SessionAuthGateway {
  signInWithPassword(credentials: LoginCredentials): Promise<SessionClaims>;
  getClaims(): Promise<SessionClaims | null>;
  signOutCurrent(): Promise<void>;
}

type SupabaseSessionClient = {
  auth: {
    signInWithPassword(credentials: {
      email: string;
      password: string;
    }): Promise<{
      data: { session: { access_token: string } | null } | null;
      error: unknown;
    }>;
    getClaims(): Promise<{
      data: { claims: SessionClaims } | null;
      error: unknown;
    }>;
    getClaims(jwt: string): Promise<{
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

  async signInWithPassword(
    credentials: LoginCredentials,
  ): Promise<SessionClaims> {
    const { data, error } = await this.client.auth.signInWithPassword({
      email: credentials.email,
      password: credentials.senha,
    });

    const accessToken = data?.session?.access_token;
    if (error || !accessToken) {
      throw new SessionAuthOperationError();
    }

    const claimsResult = await this.client.auth.getClaims(accessToken);
    if (claimsResult.error || !claimsResult.data?.claims) {
      throw new SessionAuthOperationError();
    }

    return claimsResult.data.claims;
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
