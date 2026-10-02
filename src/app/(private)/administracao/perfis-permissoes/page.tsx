import { requireAdminPagePermission } from "@/modules/admin/page-correlation";
import { PerfisPage } from "@/modules/admin/perfis/components/perfis-page";
import { ADMIN_NAVIGATION_PERMISSIONS } from "@/modules/admin/navigation/admin-navigation.permissions";

export default async function PerfisPermissoesPage() {
  await requireAdminPagePermission(
    ADMIN_NAVIGATION_PERMISSIONS.perfisVisualizar,
    "perfis.page",
  );

  return <PerfisPage />;
}
