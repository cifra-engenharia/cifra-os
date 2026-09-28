import { requireAdminPagePermission } from "@/modules/admin/page-correlation";
import { AdminNavigationPage } from "@/modules/admin/navigation/components/admin-navigation-page";
import { ADMIN_NAVIGATION_PERMISSIONS } from "@/modules/admin/navigation/admin-navigation.permissions";

export default async function AuditoriaAdministracaoPage() {
  await requireAdminPagePermission(
    ADMIN_NAVIGATION_PERMISSIONS.auditoriaGerenciar,
    "auditoria.page",
  );

  return (
    <AdminNavigationPage
      title="Auditoria"
      description="Área administrativa de auditoria."
    />
  );
}
