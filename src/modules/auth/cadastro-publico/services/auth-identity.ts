import type { CodigoInconsistenciaVinculoAuth } from "../domain/errors";
import { InconsistenciaVinculoAuthError } from "../domain/errors";
import { normalizeCorporateEmail } from "../security/normalization";
import { validateUuid } from "./validation";

type AuthIdentitySource = {
  sub?: unknown;
  email?: unknown;
  app_metadata?: unknown;
};

export type AuthenticatedCadastroIdentity = {
  authUserId: string;
  funcionarioId: string | null;
  vinculoAdministrado?: true;
  email: string;
};

function invalid(code: CodigoInconsistenciaVinculoAuth): never {
  throw new InconsistenciaVinculoAuthError(code);
}

function readFuncionarioId(appMetadata: unknown): string | null {
  if (!appMetadata || typeof appMetadata !== "object") {
    return invalid("METADATA_FUNCIONARIO_INVALIDA");
  }

  if (!("funcionario_id" in appMetadata)) {
    if (
      "vinculo_administrado" in appMetadata &&
      appMetadata.vinculo_administrado === true
    )
      return null;
    if (
      "cadastro_publico_email" in appMetadata &&
      appMetadata.cadastro_publico_email === true
    ) {
      return null;
    }
    return invalid("METADATA_FUNCIONARIO_INVALIDA");
  }

  const value = appMetadata.funcionario_id;

  if (typeof value !== "string") {
    return invalid("METADATA_FUNCIONARIO_INVALIDA");
  }

  try {
    return validateUuid(value);
  } catch {
    return invalid("METADATA_FUNCIONARIO_INVALIDA");
  }
}

export function extractAuthenticatedCadastroIdentity(
  source: AuthIdentitySource,
): AuthenticatedCadastroIdentity {
  if (typeof source.sub !== "string") {
    return invalid("AUTH_USER_DIVERGENTE");
  }

  let authUserId: string;

  try {
    authUserId = validateUuid(source.sub);
  } catch {
    return invalid("AUTH_USER_DIVERGENTE");
  }

  if (typeof source.email !== "string") {
    return invalid("METADATA_FUNCIONARIO_INVALIDA");
  }

  let email: string;

  try {
    email = normalizeCorporateEmail(source.email);
  } catch {
    return invalid("METADATA_FUNCIONARIO_INVALIDA");
  }

  return {
    authUserId,
    funcionarioId: readFuncionarioId(source.app_metadata),
    ...(source.app_metadata &&
    typeof source.app_metadata === "object" &&
    "vinculo_administrado" in source.app_metadata &&
    source.app_metadata.vinculo_administrado === true
      ? { vinculoAdministrado: true as const }
      : {}),
    email,
  };
}
