import { privateApiError, privateApiJson } from "@/core/http/private-api-response";
import { requirePermissionContext } from "@/modules/auth/authorization/authorization.server";
import { ADMIN_NAVIGATION_PERMISSIONS } from "@/modules/admin/navigation/admin-navigation.permissions";
import { presentUsuario, presentUsuarioReferences } from "@/modules/admin/usuarios/usuarios.presentation";
import { createUsuarioRuntime } from "@/modules/admin/usuarios/runtime";

export async function GET(request: Request) {
  try {
    const { user, permissions } = await requirePermissionContext(ADMIN_NAVIGATION_PERMISSIONS.usuariosVisualizar);
    const runtime = createUsuarioRuntime();
    const [result, references] = await Promise.all([
      runtime.usuarios.list(Object.fromEntries(new URL(request.url).searchParams)),
      runtime.usuarios.references(),
    ]);
    const admin = user.tipoUsuario === "ADMIN";
    const can = (permission: string) => admin || permissions.has(permission);
    return privateApiJson({
      items: result.items.map(presentUsuario),
      references: presentUsuarioReferences(references),
      total: result.total,
      pagina: result.pagina,
      totalPages: result.totalPages,
      filters: result.filters,
      capabilities: {
        editar: can("admin.usuarios.editar"),
        alterarStatus: can("admin.usuarios.alterar_status"),
        gerenciarPerfis: can("admin.usuarios.gerenciar_perfis"),
      },
    });
  } catch (error) {
    return privateApiError(error);
  }
}
