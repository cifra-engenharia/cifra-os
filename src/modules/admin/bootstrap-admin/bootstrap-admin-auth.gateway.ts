import type { SupabaseClient } from "@supabase/supabase-js";

export type BootstrapAdminAuthUser = {
  id: string;
};

export interface BootstrapAdminAuthGateway {
  criarUsuario(input: {
    email: string;
    senha: string;
  }): Promise<BootstrapAdminAuthUser>;
  excluirUsuario(authUserId: string): Promise<void>;
}

export class BootstrapAdminAuthOperationError extends Error {
  constructor(public readonly operation: "CRIACAO" | "EXCLUSAO") {
    super("A operação administrativa no provedor de autenticação falhou.");
    this.name = "BootstrapAdminAuthOperationError";
  }
}

export class SupabaseBootstrapAdminAuthGateway implements BootstrapAdminAuthGateway {
  constructor(private readonly client: SupabaseClient) {}

  async criarUsuario(input: {
    email: string;
    senha: string;
  }): Promise<BootstrapAdminAuthUser> {
    const { data, error } = await this.client.auth.admin.createUser({
      email: input.email,
      password: input.senha,
      email_confirm: true,
    });

    if (error || !data.user) {
      throw new BootstrapAdminAuthOperationError("CRIACAO");
    }

    return { id: data.user.id };
  }

  async excluirUsuario(authUserId: string): Promise<void> {
    const { error } = await this.client.auth.admin.deleteUser(authUserId);

    if (error) {
      throw new BootstrapAdminAuthOperationError("EXCLUSAO");
    }
  }
}
