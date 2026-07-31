import "server-only";

import { redirect } from "next/navigation";

import { privateRouteDestination } from "./private-route";
import { createSessionRuntime } from "./runtime";
import type { SessionAccessResult } from "./session-access.service";

type AuthorizedSessionAccess = Extract<
  SessionAccessResult,
  { status: "AUTORIZADO" }
>;

export async function requirePrivateRouteAccess(): Promise<AuthorizedSessionAccess> {
  const runtime = await createSessionRuntime();
  const access = await runtime.resolveAccess.execute();
  const destination = privateRouteDestination(access);

  if (destination) {
    redirect(destination);
  }

  return access as AuthorizedSessionAccess;
}
