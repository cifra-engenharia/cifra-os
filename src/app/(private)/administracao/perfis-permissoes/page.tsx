import { requirePermission } from "@/modules/auth/authorization/authorization.server";
import { AdminNavigationPage } from "@/modules/admin/navigation/components/admin-navigation-page";
import { ADMIN_NAVIGATION_PERMISSIONS } from "@/modules/admin/navigation/admin-navigation.permissions";

export default async function PerfisPermissoesPage() {
  await requirePermission(ADMIN_NAVIGATION_PERMISSIONS.perfisVisualizar);

  return (
    <AdminNavigationPage
      title="Perfis e Permissões"
      description="Área administrativa de perfis e permissões."
    />
  );
}
