import "server-only";

import { createClient } from "@supabase/supabase-js";

import { getPublicEnv } from "@/core/config/env-public";
import { createSupabaseServerClient } from "@/core/supabase/server";

export class SupabasePerfilAuthGateway {
  async verifyCurrentPassword(
    expectedId: string,
    email: string,
    currentPassword: string,
  ): Promise<boolean> {
    const { supabaseUrl, supabasePublishableKey } = getPublicEnv();
    const ephemeralClient = createClient(supabaseUrl, supabasePublishableKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });

    const { data, error } = await ephemeralClient.auth.signInWithPassword({
      email,
      password: currentPassword,
    });

    if (error || !data.user) {
      return false;
    }

    await ephemeralClient.auth.signOut({ scope: "local" }).catch(() => {});
    return data.user.id === expectedId;
  }

  async updatePassword(
    expectedId: string,
    current_password: string,
    password: string,
  ) {
    const client = await createSupabaseServerClient();
    const { data } = await client.auth.getUser();
    if (data.user?.id !== expectedId) return "RECUSADA";
    const result = await client.auth.updateUser({ password, current_password });
    if (result.error)
      return result.error.status &&
        [400, 401, 403, 422, 429].includes(result.error.status)
        ? "RECUSADA"
        : "INCERTA";
    return result.data.user?.id === expectedId ? "CONCLUIDA" : "INCERTA";
  }
}
