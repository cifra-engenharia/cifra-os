import { requirePermission } from "@/modules/auth/authorization/authorization.server";
import { AdminNavigationPage } from "@/modules/admin/navigation/components/admin-navigation-page";
import { ADMIN_NAVIGATION_PERMISSIONS } from "@/modules/admin/navigation/admin-navigation.permissions";

export default async function ConfiguracoesAdministracaoPage() {
  await requirePermission(ADMIN_NAVIGATION_PERMISSIONS.configuracoesVisualizar);

  return (
    <AdminNavigationPage
      title="Configurações"
      description="Área administrativa de configurações."
    />
  );
}
