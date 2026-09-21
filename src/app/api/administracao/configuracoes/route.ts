import {
  privateApiError,
  privateApiJson,
} from "@/core/http/private-api-response";
import { ADMIN_NAVIGATION_PERMISSIONS } from "@/modules/admin/navigation/admin-navigation.permissions";
import { createConfiguracaoRuntime } from "@/modules/admin/configuracoes/runtime";
import { requirePermissionContext } from "@/modules/auth/authorization/authorization.server";

export async function GET() {
  try {
    const { user, permissions } = await requirePermissionContext(
      ADMIN_NAVIGATION_PERMISSIONS.configuracoesVisualizar,
    );
    const items = await createConfiguracaoRuntime().configuracoes.list();
    const admin = user.tipoUsuario === "ADMIN";
    return privateApiJson({
      items: items.map((item) => ({
        ...item,
        editavel: admin || permissions.has(item.permissao),
      })),
    });
  } catch (error) {
    return privateApiError(error);
  }
}
