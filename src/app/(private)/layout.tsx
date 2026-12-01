import type { ReactNode } from "react";

import { AuthenticatedLayout } from "@/core/layout/authenticated-layout";
import { createAuthorizationRuntime } from "@/modules/auth/authorization/runtime";
import { resolverEntradaAutenticada } from "@/modules/gti/catalogo-portais.service";

export default async function PrivateLayout({
  children,
}: {
  children: ReactNode;
}) {
  const { access, inicio } = await resolverEntradaAutenticada();
  const { authorization } = await createAuthorizationRuntime();
  const permissions = await authorization.resolveEffectivePermissions(access);

  return (
    <AuthenticatedLayout
      user={{
        identificacao: access.identificacao,
        tipoUsuario: access.tipoUsuario,
        inicio,
      }}
      permissions={[...permissions]}
    >
      {children}
    </AuthenticatedLayout>
  );
}
