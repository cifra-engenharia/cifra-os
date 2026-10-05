import { createAdminCorrelation } from "@/modules/admin/correlation";
import { createUsuarioStatusRuntime } from "@/modules/admin/usuarios/usuario-status.runtime";
import { usuarioStatusErrorResponse } from "@/modules/admin/usuarios/usuario-status.http";

type Context = { params: Promise<{ id: string }> };
export async function GET(_request: Request, context: Context) {
  const correlation = createAdminCorrelation("usuarios.status.read");
  try {
    const { id } = await context.params;
    return correlation.json(await createUsuarioStatusRuntime().read(id));
  } catch (error) {
    return usuarioStatusErrorResponse(error, correlation);
  }
}
export async function PATCH(request: Request, context: Context) {
  const correlation = createAdminCorrelation("usuarios.status.save");
  try {
    const { id } = await context.params;
    return correlation.json(
      await createUsuarioStatusRuntime().save(
        id,
        await request.json(),
        correlation.correlationId,
      ),
    );
  } catch (error) {
    return usuarioStatusErrorResponse(error, correlation);
  }
}
