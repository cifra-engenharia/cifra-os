import { createAdminCorrelation } from "@/modules/admin/correlation";
import {
  requirePermission,
  hasPermission,
} from "@/modules/auth/authorization/authorization.server";
import { USUARIO_SENHA_PERMISSION } from "@/modules/admin/usuarios/usuario-senha.service";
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
    const actor = await requirePermission(
      ADMIN_NAVIGATION_PERMISSIONS.usuariosVisualizar,
    );
    const id = (await params).id;
    if (!z.uuid().safeParse(id).success)
      return correlation.error("Usuário não encontrado.", 404);
    const detail = await createUsuarioRuntime().usuarios.detail(id);
    if (!detail) return correlation.error("Usuário não encontrado.", 404);
    return correlation.json({
      ...presentUsuarioDetail(detail),
      capabilities: {
        redefinirSenha:
          detail.usuario.id !== actor.usuarioId &&
          detail.usuario.tipoUsuario === "REGULAR" &&
          detail.usuario.status !== "INATIVO" &&
          !detail.usuario.bloqueioTecnicoEmail &&
          (await hasPermission(USUARIO_SENHA_PERMISSION)),
        editarTelefoneFuncional:
          detail.usuario.tipoUsuario === "REGULAR" &&
          (await hasPermission("admin.usuarios.editar")),
      },
    });
  } catch (error) {
    return correlation.privateError(error);
  }
}
