import { requireAdminPagePermission } from "@/modules/admin/page-correlation";
import { AdminNavigationPage } from "@/modules/admin/navigation/components/admin-navigation-page";
import { ADMIN_NAVIGATION_PERMISSIONS } from "@/modules/admin/navigation/admin-navigation.permissions";

export default async function PendenciasAdministracaoPage() {
  await requireAdminPagePermission(
    ADMIN_NAVIGATION_PERMISSIONS.pendenciasVisualizar,
    "pendencias.page",
  );

  return (
    <AdminNavigationPage
      title="Pendências Administrativas"
      description="Área administrativa de pendências."
    />
  );
}
