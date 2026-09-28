import { requireAdminPagePermission } from "@/modules/admin/page-correlation";
import { AdminNavigationPage } from "@/modules/admin/navigation/components/admin-navigation-page";
import { ADMIN_NAVIGATION_PERMISSIONS } from "@/modules/admin/navigation/admin-navigation.permissions";

export default async function PerfisPermissoesPage() {
  await requireAdminPagePermission(
    ADMIN_NAVIGATION_PERMISSIONS.perfisVisualizar,
    "perfis.page",
  );

  return (
    <AdminNavigationPage
      title="Perfis e Permissões"
      description="Área administrativa de perfis e permissões."
    />
  );
}
