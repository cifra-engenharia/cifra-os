import "server-only";

export type SecretAccessDefinition = {
  chave: string;
  leitores: readonly string[];
  escritores: readonly string[];
};

// No business consumers are approved in ADM-026. Future server services must
// declare exact keys and consumers here; unlisted access is always denied.
export const SECRETS_ACCESS: readonly SecretAccessDefinition[] = [];
