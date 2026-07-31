import { AuthenticatedLayout } from "@/core/layout/authenticated-layout";
import { requirePrivateRouteAccess } from "@/modules/auth/session/private-route.server";

import { HomeContent } from "./home-content";

export default async function Home() {
  const access = await requirePrivateRouteAccess();

  return (
    <AuthenticatedLayout
      user={{
        identificacao: access.identificacao,
        tipoUsuario: access.tipoUsuario,
      }}
    >
      <HomeContent />
    </AuthenticatedLayout>
  );
}
