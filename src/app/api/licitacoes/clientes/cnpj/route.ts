import {
  privateApiError,
  privateApiJson,
} from "@/core/http/private-api-response";
import { requireAnyPermission } from "@/modules/auth/authorization/authorization.server";
import { CLIENTE_PERMISSIONS } from "@/modules/licitacoes/clientes/clientes.permissions";
import {
  CnpjLookupError,
  consultCnpj,
} from "@/modules/licitacoes/clientes/cnpj.service";

export async function GET(request: Request) {
  try {
    await requireAnyPermission([
      CLIENTE_PERMISSIONS.criar,
      CLIENTE_PERMISSIONS.editar,
    ]);
    const cnpj = new URL(request.url).searchParams.get("cnpj") ?? "";
    return privateApiJson(await consultCnpj(cnpj));
  } catch (error) {
    if (error instanceof CnpjLookupError) {
      const status = { INVALIDO: 400, NAO_ENCONTRADO: 404, INDISPONIVEL: 503 }[
        error.code
      ];
      return privateApiJson({ mensagem: error.message }, { status });
    }
    return privateApiError(error);
  }
}
