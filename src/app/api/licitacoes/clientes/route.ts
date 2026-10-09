import {
  privateApiError,
  privateApiJson,
} from "@/core/http/private-api-response";
import { requirePermissionContext } from "@/modules/auth/authorization/authorization.server";
import type { ClientesQueryData } from "@/modules/licitacoes/clientes/clientes.queries";
import { CLIENTE_PERMISSIONS } from "@/modules/licitacoes/clientes/clientes.permissions";
import { createClienteRuntime } from "@/modules/licitacoes/clientes/runtime";

export async function GET(request: Request) {
  try {
    const { user, permissions } = await requirePermissionContext(
      CLIENTE_PERMISSIONS.visualizar,
    );
    const input = Object.fromEntries(new URL(request.url).searchParams);
    const result = await createClienteRuntime().clientes.list(input);
    const isAdmin = user.tipoUsuario === "ADMIN";
    const can = (permission: string) => isAdmin || permissions.has(permission);
    const response: ClientesQueryData = {
      items: result.items.map((cliente) => ({
        id: cliente.id,
        nome: cliente.nome,
        cnpj: cliente.cnpj,
        ativo: cliente.ativo,
        versao: cliente.versao,
      })),
      total: result.total,
      pagina: result.pagina,
      totalPages: result.totalPages,
      busca: result.filters.busca,
      status: result.filters.status,
      capabilities: {
        criar: can(CLIENTE_PERMISSIONS.criar),
        editar: can(CLIENTE_PERMISSIONS.editar),
        inativar: can(CLIENTE_PERMISSIONS.inativar),
        reativar: can(CLIENTE_PERMISSIONS.reativar),
      },
    };

    return privateApiJson(response);
  } catch (error) {
    return privateApiError(error);
  }
}
