import type { ReactNode } from "react";

import { AuthenticatedLayout } from "@/core/layout/authenticated-layout";
import { createAuthorizationRuntime } from "@/modules/auth/authorization/runtime";
import { requirePrivateRouteAccess } from "@/modules/auth/session/private-route.server";

export default async function PrivateLayout({
  children,
}: {
  children: ReactNode;
}) {
  const access = await requirePrivateRouteAccess();
  const { authorization } = await createAuthorizationRuntime();
  const permissions = await authorization.resolveEffectivePermissions(access);

  return (
    <AuthenticatedLayout
      user={{
        identificacao: access.identificacao,
        tipoUsuario: access.tipoUsuario,
      }}
      permissions={[...permissions]}
    >
      {children}
    </AuthenticatedLayout>
  );
}
