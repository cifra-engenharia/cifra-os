import {
  privateApiError,
  privateApiJson,
} from "@/core/http/private-api-response";
import { requireAllPermissions } from "@/modules/auth/authorization/authorization.server";
import { CONTRATO_PERMISSIONS } from "@/modules/licitacoes/contratos/contratos.permissions";
import type { ContratoCreationData } from "@/modules/licitacoes/contratos/contratos.queries";
import { createContratoRuntime } from "@/modules/licitacoes/contratos/runtime";

export async function GET() {
  try {
    await requireAllPermissions([
      CONTRATO_PERMISSIONS.criar,
      CONTRATO_PERMISSIONS.editarValor,
    ]);
    const response: ContratoCreationData =
      await createContratoRuntime().contratos.creationContext();
    return privateApiJson(response);
  } catch (error) {
    return privateApiError(error);
  }
}
