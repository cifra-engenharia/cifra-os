import { createAdminCorrelation } from "@/modules/admin/correlation";
import { requirePermission } from "@/modules/auth/authorization/authorization.server";
import { ADMIN_NAVIGATION_PERMISSIONS } from "@/modules/admin/navigation/admin-navigation.permissions";
import { presentUsuarioDetail } from "@/modules/admin/usuarios/usuarios.presentation";
import { createUsuarioRuntime } from "@/modules/admin/usuarios/runtime";
import { z } from "zod";

export async function GET(
  _: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const correlation = createAdminCorrelation("usuarios.detail");
  try {
    await requirePermission(ADMIN_NAVIGATION_PERMISSIONS.usuariosVisualizar);
    const id = (await params).id;
    if (!z.uuid().safeParse(id).success)
      return correlation.error("Usuário não encontrado.", 404);
    const detail = await createUsuarioRuntime().usuarios.detail(id);
    if (!detail)
      return correlation.error("Usuário não encontrado.", 404);
    return correlation.json(presentUsuarioDetail(detail));
  } catch (error) {
    return correlation.privateError(error);
  }
}
