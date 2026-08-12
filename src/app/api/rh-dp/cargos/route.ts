import {
  privateApiError,
  privateApiJson,
} from "@/core/http/private-api-response";
import { requirePermissionContext } from "@/modules/auth/authorization/authorization.server";
import type { CargosQueryData } from "@/modules/rh/cargos/cargos.queries";
import { CARGO_PERMISSIONS } from "@/modules/rh/cargos/cargos.permissions";
import { createCargoRuntime } from "@/modules/rh/cargos/runtime";

export async function GET(request: Request) {
  try {
    const { user, permissions } = await requirePermissionContext(
      CARGO_PERMISSIONS.visualizar,
    );
    const input = Object.fromEntries(new URL(request.url).searchParams);
    const result = await createCargoRuntime().cargos.list(input);
    const isAdmin = user.tipoUsuario === "ADMIN";
    const can = (permission: string) => isAdmin || permissions.has(permission);
    const response: CargosQueryData = {
      items: result.items.map((cargo) => ({
        id: cargo.id,
        nome: cargo.nome,
        categoria: cargo.categoria,
        ativo: cargo.ativo,
        versao: cargo.versao,
      })),
      total: result.total,
      pagina: result.pagina,
      totalPages: result.totalPages,
      busca: result.filters.busca,
      status: result.filters.status,
      capabilities: {
        criar: can(CARGO_PERMISSIONS.criar),
        editar: can(CARGO_PERMISSIONS.editar),
        inativar: can(CARGO_PERMISSIONS.inativar),
        reativar: can(CARGO_PERMISSIONS.reativar),
      },
    };

    return privateApiJson(response);
  } catch (error) {
    return privateApiError(error);
  }
}
