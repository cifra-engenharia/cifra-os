import {
  privateApiError,
  privateApiJson,
} from "@/core/http/private-api-response";
import { requirePermissionContext } from "@/modules/auth/authorization/authorization.server";
import { CONTRATO_PERMISSIONS } from "@/modules/licitacoes/contratos/contratos.permissions";
import type { ContratoDetailData } from "@/modules/licitacoes/contratos/contratos.queries";
import { createContratoRuntime } from "@/modules/licitacoes/contratos/runtime";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { user, permissions } = await requirePermissionContext(
      CONTRATO_PERMISSIONS.visualizar,
    );
    const isAdmin = user.tipoUsuario === "ADMIN";
    const can = (permission: string) => isAdmin || permissions.has(permission);
    const canViewValues = can(CONTRATO_PERMISSIONS.visualizarValores);
    const { id } = await context.params;
    const result = await createContratoRuntime().contratos.detail(id, {
      includeFinancial: canViewValues,
    });
    if (!result) {
      return privateApiJson(
        { mensagem: "Contrato não encontrado." },
        { status: 404 },
      );
    }

    const response: ContratoDetailData = {
      contrato: {
        id: result.id,
        codigo: result.codigo,
        nomeFantasia: result.nomeFantasia,
        contrato: result.contrato,
        cliente: result.cliente,
        estado: result.estado,
        gestor: result.gestor,
        diretor: result.diretor,
        situacao: result.situacao,
        prazoExecDias: result.prazoExecDias,
        prazoVigCont: result.prazoVigCont,
        dtInicioCont: result.dtInicioCont?.toISOString() ?? null,
        dtInicioVigCont: result.dtInicioVigCont?.toISOString() ?? null,
        dtEncExec: result.dtEncExec?.toISOString() ?? null,
        dtEncVigCont: result.dtEncVigCont?.toISOString() ?? null,
        reajusteDisp: result.reajusteDisp,
        adtRecomendado: result.adtRecomendado,
        valorContratual: decimal(result.valorContratual, canViewValues),
        saldoEstimado: decimal(result.saldoEstimado, canViewValues),
        percExecutado: decimal(result.percExecutado, canViewValues),
        garantias: result.garantias.map((item) => ({
          ...item,
          valorGarantia: decimal(item.valorGarantia, canViewValues),
          vigGarantia: item.vigGarantia?.toISOString() ?? null,
        })),
        obs: result.obs,
        ativo: result.ativo,
        versao: result.versao,
        vigencia: result.vigencia,
      },
      canViewValues,
      capabilities: {
        editar: result.ativo && can(CONTRATO_PERMISSIONS.editar),
        inativar: result.ativo && can(CONTRATO_PERMISSIONS.inativar),
        reativar: !result.ativo && can(CONTRATO_PERMISSIONS.reativar),
      },
    };
    return privateApiJson(response);
  } catch (error) {
    return privateApiError(error);
  }
}

function decimal(value: { toString(): string } | null, allowed: boolean) {
  return allowed && value !== null ? value.toString() : null;
}
