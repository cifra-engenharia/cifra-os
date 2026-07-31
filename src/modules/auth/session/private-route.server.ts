import "server-only";

import { redirect } from "next/navigation";

import { privateRouteDestination } from "./private-route";
import { createSessionRuntime } from "./runtime";

export async function requirePrivateRouteAccess(): Promise<void> {
  const runtime = await createSessionRuntime();
  const access = await runtime.resolveAccess.execute();
  const destination = privateRouteDestination(access);

  if (destination) {
    redirect(destination);
  }
}
