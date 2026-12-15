import { requireAuthenticatedUser } from "@/modules/auth/authorization/authorization.server";
import {
  privateApiError,
  privateApiJson,
} from "@/core/http/private-api-response";
import { createSenhaRuntime } from "@/modules/perfil/runtime";
import { PerfilError } from "@/modules/perfil/perfil.errors";
async function handle(request?: Request) {
  try {
    const user = await requireAuthenticatedUser();
    const estado = await createSenhaRuntime().executar(
      {
        usuarioId: user.usuarioId,
        tipoUsuario: user.tipoUsuario,
        incorporado: Boolean(user.incorporacao),
      },
      request ? await request.json().catch(() => null) : undefined,
    );
    return privateApiJson(
      { estado },
      { status: estado === "CONFLITO" ? 409 : 200 },
    );
  } catch (e) {
    if (e instanceof PerfilError)
      return privateApiJson(
        { mensagem: e.message },
        {
          status: [
            "CONTA_ADMIN",
            "SENHA_BLOQUEADA_INCORPORACAO",
            "NAO_ENCONTRADO",
          ].includes(e.code)
            ? 403
            : 400,
        },
      );
    return privateApiError(e);
  }
}
export function GET() {
  return handle();
}
export function POST(request: Request) {
  return handle(request);
}
