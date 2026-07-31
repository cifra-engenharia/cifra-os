import "server-only";

import { getServerEnv } from "@/core/config/env-server";
import { createSupabaseAdminClientWithCredentials } from "@/core/supabase/admin-client";

export function createSupabaseAdminClient() {
  const { supabaseSecretKey, supabaseUrl } = getServerEnv();

  return createSupabaseAdminClientWithCredentials({
    supabaseUrl,
    supabaseSecretKey,
  });
}
