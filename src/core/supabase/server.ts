import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

import { getPublicEnv } from "@/core/config/env-public";

export async function createSupabaseServerClient(fetcher?: typeof fetch) {
  const cookieStore = await cookies();
  const { supabasePublishableKey, supabaseUrl } = getPublicEnv();

  return createServerClient(supabaseUrl, supabasePublishableKey, {
    ...(fetcher ? { global: { fetch: fetcher } } : {}),
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, options, value }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Server Components não podem escrever cookies. O Proxy os atualiza.
        }
      },
    },
  });
}
