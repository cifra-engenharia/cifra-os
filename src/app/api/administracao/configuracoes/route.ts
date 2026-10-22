import { createAdminCorrelation } from "@/modules/admin/correlation";
import { ADMIN_NAVIGATION_PERMISSIONS } from "@/modules/admin/navigation/admin-navigation.permissions";
import { createConfiguracaoRuntime } from "@/modules/admin/configuracoes/runtime";
import { requirePermissionContext } from "@/modules/auth/authorization/authorization.server";

export async function GET() {
  const correlation = createAdminCorrelation("configuracoes.list");
  try {
    const { user, permissions } = await requirePermissionContext(
      ADMIN_NAVIGATION_PERMISSIONS.configuracoesVisualizar,
    );
    const items = await createConfiguracaoRuntime().configuracoes.list();
    const admin = user.tipoUsuario === "ADMIN";
    return correlation.json({
      items: items.map((item) => ({
        ...item,
        editavel:
          admin || (!item.somenteAdmin && permissions.has(item.permissao)),
      })),
    });
  } catch (error) {
    return correlation.privateError(error);
  }
}
