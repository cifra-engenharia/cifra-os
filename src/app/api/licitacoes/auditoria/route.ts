import {
  privateApiError,
  privateApiJson,
} from "@/core/http/private-api-response";
import { requirePermissionContext } from "@/modules/auth/authorization/authorization.server";
import { AUDITORIA_LICITACOES_PERMISSIONS } from "@/modules/licitacoes/auditoria/auditoria.permissions";
import { createAuditoriaRuntime } from "@/modules/licitacoes/auditoria/runtime";

export async function GET(request: Request) {
  try {
    const { user, permissions } = await requirePermissionContext(
      AUDITORIA_LICITACOES_PERMISSIONS.visualizar,
    );
    const includeFinancial =
      user.tipoUsuario === "ADMIN" ||
      permissions.has(AUDITORIA_LICITACOES_PERMISSIONS.visualizarValores);
    const input = Object.fromEntries(new URL(request.url).searchParams);
    const result = await createAuditoriaRuntime().auditoria.list(input, {
      includeFinancial,
    });
    return privateApiJson({
      ...result,
      items: result.items.map((event) => ({
        ...event,
        usuario: event.usuario
          ? {
              id: event.usuario.id,
              nome: event.usuario.funcionario?.nome ?? event.usuario.email,
              email: event.usuario.email,
            }
          : null,
        createdAt: event.createdAt.toISOString(),
      })),
      canViewFinancial: includeFinancial,
    });
  } catch (error) {
    return privateApiError(error);
  }
}
