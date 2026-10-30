import "server-only";

import { createSupabaseAdminClient } from "@/core/supabase/admin";
import { createSupabaseServerClient } from "@/core/supabase/server";
import type { SessionClaims } from "../session/session-auth.gateway";

export async function authenticateWithTemporaryPassword(
  input: {
    authUserId: string;
    email: string;
  },
  fetcher?: typeof fetch,
): Promise<SessionClaims> {
  const admin = fetcher
    ? createSupabaseAdminClient(fetcher)
    : createSupabaseAdminClient();
  const existing = await admin.auth.admin.getUserById(input.authUserId);
  if (
    existing.error ||
    existing.data?.user?.id !== input.authUserId ||
    existing.data?.user?.email?.toLowerCase() !== input.email
  ) {
    throw new Error("Falha na autenticação temporária.");
  }
  const { data: link, error: linkError } = await admin.auth.admin.generateLink({
    type: "magiclink",
    email: input.email,
  });
  const tokenHash = link?.properties?.hashed_token;
  if (linkError || link?.user.id !== input.authUserId || !tokenHash) {
    throw new Error("Falha na autenticação temporária.");
  }

  const server = fetcher
    ? await createSupabaseServerClient(fetcher)
    : await createSupabaseServerClient();
  const verified = await server.auth.verifyOtp({
    token_hash: tokenHash,
    type: "magiclink",
  });
  const accessToken = verified.data.session?.access_token;
  if (
    verified.error ||
    verified.data.user?.id !== input.authUserId ||
    !accessToken
  ) {
    await server.auth.signOut({ scope: "local" });
    throw new Error("Falha na autenticação temporária.");
  }
  const claims = await server.auth.getClaims(accessToken);
  if (claims.error || claims.data?.claims?.sub !== input.authUserId) {
    await server.auth.signOut({ scope: "local" });
    throw new Error("Falha na autenticação temporária.");
  }
  return claims.data.claims;
}
