import { createSupabaseAdminClient } from "@/core/supabase/admin";

import type { CriarUsuarioAuthGateway } from "./criar-usuario.repository";

export class SupabaseCriarUsuarioAuthGateway implements CriarUsuarioAuthGateway {
  constructor(
    private readonly clientFactory: typeof createSupabaseAdminClient = createSupabaseAdminClient,
  ) {}

  async create(input: {
    email: string;
    funcionarioId: string;
    internalPassword: string;
  }): Promise<string> {
    const { data, error } = await this.clientFactory().auth.admin.createUser({
      email: input.email,
      password: input.internalPassword,
      email_confirm: true,
      app_metadata: { funcionario_id: input.funcionarioId },
    });
    if (error || !data.user?.id) throw new Error("AUTH_CREATE_FAILED");
    return data.user.id;
  }

  async remove(authUserId: string): Promise<void> {
    const { error } = await this.clientFactory().auth.admin.deleteUser(
      authUserId,
      false,
    );
    if (error) throw new Error("AUTH_DELETE_FAILED");
  }
}
