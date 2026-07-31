import "server-only";

import { createClient } from "@supabase/supabase-js";

import { getServerEnv } from "@/core/config/env-server";

export function createSupabaseAdminClient() {
  const { supabaseSecretKey, supabaseUrl } = getServerEnv();

  return createClient(supabaseUrl, supabaseSecretKey, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
  });
}
