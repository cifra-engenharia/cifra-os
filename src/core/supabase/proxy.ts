import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";

import { getPublicEnv } from "@/core/config/env-public";

export async function updateSupabaseSession(request: NextRequest) {
  const responseCookies: {
    name: string;
    options: CookieOptions;
    value: string;
  }[] = [];
  const responseHeaders = new Map<string, string>();

  let response = NextResponse.next({ request });
  const { supabasePublishableKey, supabaseUrl } = getPublicEnv();

  const supabase = createServerClient(supabaseUrl, supabasePublishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });

        responseCookies.push(...cookiesToSet);
        Object.entries(headers).forEach(([name, value]) => {
          responseHeaders.set(name, value);
        });

        response = NextResponse.next({ request });

        responseCookies.forEach(({ name, options, value }) => {
          response.cookies.set(name, value, options);
        });

        responseHeaders.forEach((value, name) => {
          response.headers.set(name, value);
        });
      },
    },
  });

  await supabase.auth.getClaims();

  return response;
}
