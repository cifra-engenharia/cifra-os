import { createBrowserClient } from "@supabase/ssr";

import { getPublicEnv } from "@/core/config/env-public";

export function createSupabaseBrowserClient() {
  const { supabasePublishableKey, supabaseUrl } = getPublicEnv();

  return createBrowserClient(supabaseUrl, supabasePublishableKey);
}
