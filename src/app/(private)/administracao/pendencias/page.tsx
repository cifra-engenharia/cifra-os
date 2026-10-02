import { requireAdminPagePermission } from "@/modules/admin/page-correlation";
import { Suspense } from "react";
import { PendenciasPage } from "@/modules/admin/pendencias/components/pendencias-page";
import { QueryPageLoading } from "@/core/query/query-page-state";
import { ADMIN_NAVIGATION_PERMISSIONS } from "@/modules/admin/navigation/admin-navigation.permissions";

export default async function PendenciasAdministracaoPage() {
  await requireAdminPagePermission(
    ADMIN_NAVIGATION_PERMISSIONS.pendenciasVisualizar,
    "pendencias.page",
  );

  return (
    <Suspense fallback={<QueryPageLoading label="Carregando pendências" />}>
      <PendenciasPage />
    </Suspense>
  );
}
