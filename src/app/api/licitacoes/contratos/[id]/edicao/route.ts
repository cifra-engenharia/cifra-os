import {
  privateApiError,
  privateApiJson,
} from "@/core/http/private-api-response";
import { requirePermissionContext } from "@/modules/auth/authorization/authorization.server";
import { CONTRATO_PERMISSIONS } from "@/modules/licitacoes/contratos/contratos.permissions";
import { createContratoRuntime } from "@/modules/licitacoes/contratos/runtime";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { user, permissions } = await requirePermissionContext(
      CONTRATO_PERMISSIONS.editar,
    );
    const can = (permission: string) =>
      user.tipoUsuario === "ADMIN" || permissions.has(permission);
    const result = await createContratoRuntime().contratos.editContext(
      (await context.params).id,
      { includeFinancial: can(CONTRATO_PERMISSIONS.visualizarValores) },
    );
    if (!result)
      return privateApiJson(
        { mensagem: "Contrato não encontrado." },
        { status: 404 },
      );
    const { detail, references } = result;
    return privateApiJson({
      contrato: {
        ...detail,
        dtInicioCont: detail.dtInicioCont?.toISOString() ?? null,
        dtInicioVigCont: detail.dtInicioVigCont?.toISOString() ?? null,
        dtEncExec: detail.dtEncExec?.toISOString() ?? null,
        dtEncVigCont: detail.dtEncVigCont?.toISOString() ?? null,
        garantias: detail.garantias.map((item) => ({
          ...item,
          valorGarantia: can(CONTRATO_PERMISSIONS.visualizarValores)
            ? decimal(item.valorGarantia)
            : null,
          vigGarantia: item.vigGarantia?.toISOString() ?? null,
        })),
        valorContratual: decimal(detail.valorContratual),
        saldoEstimado: decimal(detail.saldoEstimado),
        percExecutado: decimal(detail.percExecutado),
      },
      canViewValues: can(CONTRATO_PERMISSIONS.visualizarValores),
      canEditValues: can(CONTRATO_PERMISSIONS.editarValor),
      capabilities: { editar: true, inativar: false, reativar: false },
      references,
    });
  } catch (error) {
    return privateApiError(error);
  }
}
function decimal(value: { toString(): string } | null) {
  return value?.toString() ?? null;
}
