import {
  privateApiError,
  privateApiJson,
} from "@/core/http/private-api-response";
import { requirePermissionContext } from "@/modules/auth/authorization/authorization.server";
import { createVigenciaRuntime } from "@/modules/licitacoes/vigencia/runtime";
import { VIGENCIA_PERMISSIONS } from "@/modules/licitacoes/vigencia/vigencia.permissions";
import type { VigenciaQueryData } from "@/modules/licitacoes/vigencia/vigencia.queries";

export async function GET() {
  try {
    const { user, permissions } = await requirePermissionContext(
      VIGENCIA_PERMISSIONS.visualizar,
    );
    const { faixas, configuracao } =
      await createVigenciaRuntime().vigencia.getConfiguration();
    const response: VigenciaQueryData = {
      faixas,
      configuracao,
      canEdit:
        user.tipoUsuario === "ADMIN" ||
        permissions.has(VIGENCIA_PERMISSIONS.editar),
    };

    return privateApiJson(response);
  } catch (error) {
    return privateApiError(error);
  }
}
