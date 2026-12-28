import "server-only";
import { createSupabaseAdminClient } from "@/core/supabase/admin";
import { extractAuthenticatedCadastroIdentity } from "@/modules/auth/cadastro-publico/services/auth-identity";
import {
  VinculoError,
  type VinculoAuth,
  type Conta,
  type Estado,
} from "./usuario-vinculo.service";
import type { User } from "@supabase/supabase-js";

function state(user: User | null, account: Conta): Estado {
  if (
    !user ||
    user.id !== account.authUserId ||
    user.email?.toLowerCase() !== account.email
  )
    throw new VinculoError("AUTH");
  const identity = extractAuthenticatedCadastroIdentity({
    sub: user.id,
    email: user.email,
    app_metadata: user.app_metadata,
  });
  return {
    funcionarioId: identity.funcionarioId,
    administrado: !!identity.vinculoAdministrado,
  };
}
export class SupabaseVinculoAuth implements VinculoAuth {
  constructor(private factory = createSupabaseAdminClient) {}
  private admin() {
    return this.factory((url, init) =>
      fetch(url, { ...init, signal: AbortSignal.timeout(5000) }),
    ).auth.admin;
  }
  async read(user: Conta) {
    try {
      const { data } = await this.admin().getUserById(user.authUserId);
      return state(data.user, user);
    } catch {
      throw new VinculoError("AUTH");
    }
  }
  async write(user: Conta, next: Estado) {
    try {
      const { data } = await this.admin().updateUserById(user.authUserId, {
        app_metadata: {
          funcionario_id: next.funcionarioId,
          vinculo_administrado: next.administrado || null,
        },
      });
      const actual = state(data.user, user);
      if (
        actual.funcionarioId !== next.funcionarioId ||
        actual.administrado !== next.administrado
      )
        throw new VinculoError("AUTH");
    } catch {
      throw new VinculoError("AUTH");
    }
  }
}
