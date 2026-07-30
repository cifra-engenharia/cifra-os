import "server-only";

import { createClient } from "@supabase/supabase-js";

import { getPublicEnv } from "@/core/config/env-public";
import { createSupabaseAdminClient } from "@/core/supabase/admin";

import type {
  AuthUserCadastroPublico,
  AtualizarMetadataAuthInput,
  CadastroPublicoAuthGateway,
  CadastrarUsuarioAuthInput,
  CadastrarUsuarioAuthOutput,
  ReenviarConfirmacaoAuthInput,
} from "./cadastro-publico-auth.gateway";

type PublicClientFactory = typeof createPublicAuthClient;
type AdminClientFactory = typeof createSupabaseAdminClient;

export class AuthProviderOperationError extends Error {
  constructor() {
    super("A operação no provedor de autenticação falhou.");
    this.name = "AuthProviderOperationError";
  }
}

function toAuthUser(
  user: {
    id: string;
    user_metadata?: Record<string, unknown>;
    app_metadata?: Record<string, unknown>;
  } | null,
): AuthUserCadastroPublico | null {
  if (!user) {
    return null;
  }

  return {
    id: user.id,
    userMetadata: { ...(user.user_metadata ?? {}) },
    appMetadata: { ...(user.app_metadata ?? {}) },
  };
}

export function createPublicAuthClient() {
  const { supabasePublishableKey, supabaseUrl } = getPublicEnv();

  return createClient(supabaseUrl, supabasePublishableKey, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
  });
}

export class SupabaseCadastroPublicoAuthGateway implements CadastroPublicoAuthGateway {
  constructor(
    private readonly publicClientFactory: PublicClientFactory = createPublicAuthClient,
    private readonly adminClientFactory: AdminClientFactory = createSupabaseAdminClient,
  ) {}

  async cadastrarUsuario(
    input: CadastrarUsuarioAuthInput,
  ): Promise<CadastrarUsuarioAuthOutput> {
    const client = this.publicClientFactory();
    const { data, error } = await client.auth.signUp({
      email: input.email,
      password: input.senha,
      options: {
        data: {
          signup_nonce: input.signupNonce,
        },
        emailRedirectTo: input.emailRedirectTo,
      },
    });

    if (error) {
      throw new AuthProviderOperationError();
    }

    return {
      usuario: toAuthUser(data.user),
      sessaoCriada: data.session !== null,
    };
  }

  async reenviarConfirmacao(
    input: ReenviarConfirmacaoAuthInput,
  ): Promise<void> {
    const client = this.publicClientFactory();
    const { error } = await client.auth.resend({
      type: "signup",
      email: input.email,
      options: {
        emailRedirectTo: input.emailRedirectTo,
      },
    });

    if (error) {
      throw new AuthProviderOperationError();
    }
  }

  async consultarUsuarioPorId(
    authUserId: string,
  ): Promise<AuthUserCadastroPublico | null> {
    const client = this.adminClientFactory();
    const { data, error } = await client.auth.admin.getUserById(authUserId);

    if (error) {
      throw new AuthProviderOperationError();
    }

    return toAuthUser(data.user);
  }

  async atualizarMetadata(
    authUserId: string,
    input: AtualizarMetadataAuthInput,
  ): Promise<void> {
    const client = this.adminClientFactory();
    const { error } = await client.auth.admin.updateUserById(authUserId, {
      user_metadata: input.userMetadata,
      app_metadata: input.appMetadata,
    });

    if (error) {
      throw new AuthProviderOperationError();
    }
  }

  async excluirUsuario(authUserId: string): Promise<void> {
    const client = this.adminClientFactory();
    const { error } = await client.auth.admin.deleteUser(authUserId);

    if (error) {
      throw new AuthProviderOperationError();
    }
  }
}
