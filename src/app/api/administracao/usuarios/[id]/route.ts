import {
  privateApiError,
  privateApiJson,
} from "@/core/http/private-api-response";
import { requirePermission } from "@/modules/auth/authorization/authorization.server";
import { ADMIN_NAVIGATION_PERMISSIONS } from "@/modules/admin/navigation/admin-navigation.permissions";
import { presentUsuarioDetail } from "@/modules/admin/usuarios/usuarios.presentation";
import { createUsuarioRuntime } from "@/modules/admin/usuarios/runtime";
import { z } from "zod";

export async function GET(
  _: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    await requirePermission(ADMIN_NAVIGATION_PERMISSIONS.usuariosVisualizar);
    const id = (await params).id;
    if (!z.uuid().safeParse(id).success)
      return privateApiJson(
        { mensagem: "Usuário não encontrado." },
        { status: 404 },
      );
    const detail = await createUsuarioRuntime().usuarios.detail(id);
    if (!detail)
      return privateApiJson(
        { mensagem: "Usuário não encontrado." },
        { status: 404 },
      );
    return privateApiJson(presentUsuarioDetail(detail));
  } catch (error) {
    return privateApiError(error);
  }
}
