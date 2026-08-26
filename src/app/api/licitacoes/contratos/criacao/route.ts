import {
  privateApiError,
  privateApiJson,
} from "@/core/http/private-api-response";
import {
  hasPermission,
  requireAllPermissions,
} from "@/modules/auth/authorization/authorization.server";
import { CONTRATO_PERMISSIONS } from "@/modules/licitacoes/contratos/contratos.permissions";
import type { ContratoCreationData } from "@/modules/licitacoes/contratos/contratos.queries";
import { createContratoRuntime } from "@/modules/licitacoes/contratos/runtime";
import { VIGENCIA_PERMISSIONS } from "@/modules/licitacoes/vigencia/vigencia.permissions";

export async function GET() {
  try {
    await requireAllPermissions([
      CONTRATO_PERMISSIONS.criar,
      CONTRATO_PERMISSIONS.editarValor,
    ]);
    const [context, canConfigureVigencia] = await Promise.all([
      createContratoRuntime().contratos.creationContext(),
      hasPermission(VIGENCIA_PERMISSIONS.editar),
    ]);
    const response: ContratoCreationData = { ...context, canConfigureVigencia };
    return privateApiJson(response);
  } catch (error) {
    return privateApiError(error);
  }
}
