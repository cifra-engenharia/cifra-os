import { requirePermission } from "@/modules/auth/authorization/authorization.server";
import { AdminNavigationPage } from "@/modules/admin/navigation/components/admin-navigation-page";
import { ADMIN_NAVIGATION_PERMISSIONS } from "@/modules/admin/navigation/admin-navigation.permissions";

export default async function AdministracaoPage() {
  await requirePermission(ADMIN_NAVIGATION_PERMISSIONS.dashboardVisualizar);

  return (
    <AdminNavigationPage
      title="Dashboard Administrativo"
      description="Acompanhe e acesse as áreas administrativas disponíveis para o seu perfil."
    />
  );
}
