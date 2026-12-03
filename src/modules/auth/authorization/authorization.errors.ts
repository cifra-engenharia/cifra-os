export type AuthorizationErrorCode =
  | "AUTHENTICATION_REQUIRED"
  | "ACCESS_DENIED"
  | "AUTHORIZATION_UNAVAILABLE"
  | "ACCESS_CONTEXT_CHANGED";

const errorMessages: Record<AuthorizationErrorCode, string> = {
  AUTHENTICATION_REQUIRED: "Autenticação necessária.",
  ACCESS_CONTEXT_CHANGED:
    "A conta em uso mudou. Atualize a tela e tente novamente.",
  ACCESS_DENIED: "Acesso não autorizado.",
  AUTHORIZATION_UNAVAILABLE: "Não foi possível validar o acesso.",
};

export class AuthorizationError extends Error {
  constructor(readonly code: AuthorizationErrorCode) {
    super(errorMessages[code]);
    this.name = "AuthorizationError";
  }
}
