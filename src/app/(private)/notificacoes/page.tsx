import { Suspense } from "react";
import { requirePrivateRouteAccess } from "@/modules/auth/session/private-route.server";
import { QueryPageLoading } from "@/core/query/query-page-state";
import { NotificacoesPage } from "@/modules/admin/notificacoes/components/notificacoes-page";
export default async function NotificacoesRoute() {
  await requirePrivateRouteAccess();
  return (
    <Suspense fallback={<QueryPageLoading label="Carregando notificações" />}>
      <NotificacoesPage />
    </Suspense>
  );
}
