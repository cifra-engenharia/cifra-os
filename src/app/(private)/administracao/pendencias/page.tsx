import { requirePermission } from "@/modules/auth/authorization/authorization.server";
import { AdminNavigationPage } from "@/modules/admin/navigation/components/admin-navigation-page";
import { ADMIN_NAVIGATION_PERMISSIONS } from "@/modules/admin/navigation/admin-navigation.permissions";

export default async function PendenciasAdministracaoPage() {
  await requirePermission(ADMIN_NAVIGATION_PERMISSIONS.pendenciasVisualizar);

  return (
    <AdminNavigationPage
      title="Pendências Administrativas"
      description="Área administrativa de pendências."
    />
  );
}
