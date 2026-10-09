import {
  privateApiError,
  privateApiJson,
} from "@/core/http/private-api-response";
import { requirePermissionContext } from "@/modules/auth/authorization/authorization.server";
import { CONTRATO_PERMISSIONS } from "@/modules/licitacoes/contratos/contratos.permissions";
import type { ContratosQueryData } from "@/modules/licitacoes/contratos/contratos.queries";
import { createContratoRuntime } from "@/modules/licitacoes/contratos/runtime";

export async function GET(request: Request) {
  try {
    const { user, permissions } = await requirePermissionContext(
      CONTRATO_PERMISSIONS.visualizar,
    );
    const canViewValues =
      user.tipoUsuario === "ADMIN" ||
      permissions.has(CONTRATO_PERMISSIONS.visualizarValores);
    const canCreate =
      user.tipoUsuario === "ADMIN" ||
      (permissions.has(CONTRATO_PERMISSIONS.criar) &&
        permissions.has(CONTRATO_PERMISSIONS.editarValor));
    const canInactivate =
      user.tipoUsuario === "ADMIN" ||
      permissions.has(CONTRATO_PERMISSIONS.inativar);
    const canReactivate =
      user.tipoUsuario === "ADMIN" ||
      permissions.has(CONTRATO_PERMISSIONS.reativar);
    const input = Object.fromEntries(new URL(request.url).searchParams);
    const result = await createContratoRuntime().contratos.list(input, {
      includeFinancial: canViewValues,
    });
    const response: ContratosQueryData = {
      items: result.items.map((contrato) => ({
        id: contrato.id,
        codigo: contrato.codigo,
        nomeFantasia: contrato.nomeFantasia,
        contrato: contrato.contrato,
        cliente: contrato.cliente,
        estado: contrato.estado,
        gestor: contrato.gestor,
        situacao: contrato.situacao,
        dtInicioCont: contrato.dtInicioCont?.toISOString() ?? null,
        dtInicioVigCont: contrato.dtInicioVigCont?.toISOString() ?? null,
        dtEncVigCont: contrato.dtEncVigCont?.toISOString() ?? null,
        ativo: contrato.ativo,
        versao: contrato.versao,
        valorContratual:
          canViewValues && contrato.valorContratual !== null
            ? contrato.valorContratual.toString()
            : null,
        vigencia: contrato.vigencia,
      })),
      total: result.total,
      pagina: result.pagina,
      totalPages: result.totalPages,
      filters: result.filters,
      references: result.references,
      canViewValues,
      canCreate,
      canInactivate,
      canReactivate,
    };

    return privateApiJson(response);
  } catch (error) {
    return privateApiError(error);
  }
}
