import { QueryPageLoading } from "@/core/query/query-page-state";
import { requireAdminPagePermission } from "@/modules/admin/page-correlation";
import { Suspense } from "react";
import { ConsultaAuditoriaPage } from "@/modules/admin/auditoria/components/consulta-page";
import { ADMIN_NAVIGATION_PERMISSIONS } from "@/modules/admin/navigation/admin-navigation.permissions";

export default async function AuditoriaAdministracaoPage() {
  await requireAdminPagePermission(
    ADMIN_NAVIGATION_PERMISSIONS.auditoriaGerenciar,
    "auditoria.page",
  );

  return (
    <Suspense fallback={<QueryPageLoading label="Carregando auditoria…" />}>
      <ConsultaAuditoriaPage />
    </Suspense>
  );
}
