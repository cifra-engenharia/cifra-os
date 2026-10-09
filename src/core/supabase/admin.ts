import "server-only";

import { createClient } from "@supabase/supabase-js";

import { getServerEnv } from "@/core/config/env-server";

export function createSupabaseAdminClient(fetcher?: typeof fetch) {
  const { supabaseSecretKey, supabaseUrl } = getServerEnv();

  return createClient(supabaseUrl, supabaseSecretKey, {
    ...(fetcher ? { global: { fetch: fetcher } } : {}),
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
  });
}
