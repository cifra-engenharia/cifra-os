import { requirePermission } from "@/modules/auth/authorization/authorization.server";
import { AdminNavigationPage } from "@/modules/admin/navigation/components/admin-navigation-page";
import { ADMIN_NAVIGATION_PERMISSIONS } from "@/modules/admin/navigation/admin-navigation.permissions";

export default async function UsuariosAdministracaoPage() {
  await requirePermission(ADMIN_NAVIGATION_PERMISSIONS.usuariosVisualizar);

  return (
    <AdminNavigationPage
      title="Usuários"
      description="Área administrativa de usuários."
    />
  );
}
