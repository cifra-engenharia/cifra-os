import type { ReactNode } from "react";

import { requirePrivateRouteAccess } from "@/modules/auth/session/private-route.server";

export default async function PrivateLayout({
  children,
}: {
  children: ReactNode;
}) {
  await requirePrivateRouteAccess();

  return children;
}
