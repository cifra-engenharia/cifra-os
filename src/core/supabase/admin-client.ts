import { createClient } from "@supabase/supabase-js";

type SupabaseAdminCredentials = {
  supabaseUrl: string;
  supabaseSecretKey: string;
};

export function createSupabaseAdminClientWithCredentials(
  credentials: SupabaseAdminCredentials,
) {
  return createClient(credentials.supabaseUrl, credentials.supabaseSecretKey, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
  });
}
