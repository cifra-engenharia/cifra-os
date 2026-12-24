import {
  privateApiError,
  privateApiJson,
} from "@/core/http/private-api-response";
import { requirePermissionContext } from "@/modules/auth/authorization/authorization.server";
import type { FuncionariosQueryData } from "@/modules/rh/funcionarios/funcionarios.queries";
import { FUNCIONARIO_PERMISSIONS } from "@/modules/rh/funcionarios/funcionarios.permissions";
import {
  presentFuncionario,
  presentFuncionarioReferences,
} from "@/modules/rh/funcionarios/funcionarios.presentation";
import { createFuncionarioRuntime } from "@/modules/rh/funcionarios/runtime";

export async function GET(request: Request) {
  try {
    const { user, permissions } = await requirePermissionContext(
      FUNCIONARIO_PERMISSIONS.visualizar,
    );
    const input = Object.fromEntries(new URL(request.url).searchParams);
    const runtime = createFuncionarioRuntime();
    const [result, references] = await Promise.all([
      runtime.funcionarios.list(input),
      runtime.funcionarios.references(),
    ]);
    const isAdmin = user.tipoUsuario === "ADMIN";
    const can = (permission: string) => isAdmin || permissions.has(permission);
    const response: FuncionariosQueryData = {
      items: result.items.map(presentFuncionario),
      references: presentFuncionarioReferences(references),
      total: result.total,
      pagina: result.pagina,
      totalPages: result.totalPages,
      filters: result.filters,
      capabilities: {
        importar: can(FUNCIONARIO_PERMISSIONS.importar),
        criar: can(FUNCIONARIO_PERMISSIONS.criar),
        editar: can(FUNCIONARIO_PERMISSIONS.editar),
        desligar: can(FUNCIONARIO_PERMISSIONS.desligar),
        readmitir: can(FUNCIONARIO_PERMISSIONS.readmitir),
      },
    };

    return privateApiJson(response);
  } catch (error) {
    return privateApiError(error);
  }
}
