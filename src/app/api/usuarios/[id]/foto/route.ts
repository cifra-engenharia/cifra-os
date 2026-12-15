import { z } from "zod";
import {
  requireAuthenticatedUser,
  hasPermission,
} from "@/modules/auth/authorization/authorization.server";
import { privateApiError } from "@/core/http/private-api-response";
import { obterFoto } from "@/modules/perfil/foto.server";
const headers = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
};
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireAuthenticatedUser();
    const { id } = await params;
    const foto = z.uuid().safeParse(id).success
      ? await obterFoto(id, user.usuarioId, () =>
          hasPermission("admin.usuarios.visualizar"),
        )
      : null;
    return foto
      ? new Response(foto.bytes, {
          headers: { ...headers, "Content-Type": foto.type },
        })
      : new Response(null, { status: 404, headers });
  } catch (error) {
    return privateApiError(error);
  }
}
