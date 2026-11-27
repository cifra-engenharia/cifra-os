import { createAdminCorrelation } from "@/modules/admin/correlation";
import { createUsuarioPerfisRuntime } from "@/modules/admin/usuarios/usuario-perfis.runtime";
import { usuarioPerfisErrorResponse } from "@/modules/admin/usuarios/usuario-perfis.http";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const correlation = createAdminCorrelation("usuarios.perfis.preview");
  try {
    const { id } = await context.params;
    return correlation.json(
      await createUsuarioPerfisRuntime().preview(id, await request.json()),
    );
  } catch (error) {
    return usuarioPerfisErrorResponse(error, correlation);
  }
}
