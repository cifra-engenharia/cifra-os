import type { ReactNode } from "react";

import { AuthenticatedLayout } from "@/core/layout/authenticated-layout";
import { requirePrivateRouteAccess } from "@/modules/auth/session/private-route.server";

export default async function PrivateLayout({
  children,
}: {
  children: ReactNode;
}) {
  const access = await requirePrivateRouteAccess();

  return (
    <AuthenticatedLayout
      user={{
        identificacao: access.identificacao,
        tipoUsuario: access.tipoUsuario,
      }}
    >
      {children}
    </AuthenticatedLayout>
  );
}
