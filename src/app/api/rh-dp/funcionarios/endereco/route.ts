import {
  privateApiError,
  privateApiJson,
} from "@/core/http/private-api-response";
import { requireAnyPermission } from "@/modules/auth/authorization/authorization.server";
import { FUNCIONARIO_PERMISSIONS } from "@/modules/rh/funcionarios/funcionarios.permissions";
import {
  ViaCepGateway,
  ViaCepUnavailableError,
} from "@/modules/rh/funcionarios/viacep.gateway";

const CEP_PATTERN = /^\d{8}$/;

export async function GET(request: Request) {
  try {
    await requireAnyPermission([
      FUNCIONARIO_PERMISSIONS.criar,
      FUNCIONARIO_PERMISSIONS.editar,
    ]);

    const cep = new URL(request.url).searchParams.get("cep") ?? "";
    if (!CEP_PATTERN.test(cep)) {
      return privateApiJson({ mensagem: "CEP inválido." }, { status: 400 });
    }

    const address = await new ViaCepGateway().findAddress(cep);
    if (!address) {
      return privateApiJson({ mensagem: "CEP não encontrado." }, { status: 404 });
    }

    return privateApiJson(address);
  } catch (error) {
    if (error instanceof ViaCepUnavailableError) {
      return privateApiJson(
        { mensagem: "Não foi possível consultar o CEP." },
        { status: 502 },
      );
    }

    return privateApiError(error);
  }
}
