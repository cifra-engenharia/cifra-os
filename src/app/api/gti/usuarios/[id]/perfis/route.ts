import { createAdminCorrelation } from "@/modules/admin/correlation";
import { createUsuarioPerfisRuntime } from "@/modules/admin/usuarios/usuario-perfis.runtime";
import { usuarioPerfisErrorResponse } from "@/modules/admin/usuarios/usuario-perfis.http";

type Context = { params: Promise<{ id: string }> };
export async function GET(_request: Request, context: Context) {
  const correlation = createAdminCorrelation("usuarios.perfis.read");
  try {
    const { id } = await context.params;
    return correlation.json(await createUsuarioPerfisRuntime().read(id));
  } catch (error) {
    return usuarioPerfisErrorResponse(error, correlation);
  }
}
export async function PATCH(request: Request, context: Context) {
  const correlation = createAdminCorrelation("usuarios.perfis.save");
  try {
    const { id } = await context.params;
    return correlation.json(
      await createUsuarioPerfisRuntime().save(
        id,
        await request.json(),
        correlation.correlationId,
      ),
    );
  } catch (error) {
    return usuarioPerfisErrorResponse(error, correlation);
  }
}
