import { createAdminCorrelation } from "@/modules/admin/correlation";
import { createUsuarioEmailRuntime } from "@/modules/admin/usuarios/usuario-email.runtime";
import { usuarioEmailErrorResponse } from "@/modules/admin/usuarios/usuario-email.http";
type Context = { params: Promise<{ id: string }> };
export async function GET(_request: Request, context: Context) {
  const correlation = createAdminCorrelation("usuarios.email.read");
  try {
    const { id } = await context.params;
    return correlation.json(await createUsuarioEmailRuntime().read(id));
  } catch (error) {
    return usuarioEmailErrorResponse(error, correlation);
  }
}
export async function PATCH(request: Request, context: Context) {
  const correlation = createAdminCorrelation("usuarios.email.save");
  try {
    const { id } = await context.params;
    return correlation.json(
      await createUsuarioEmailRuntime().save(
        id,
        await request.json(),
        correlation.correlationId,
      ),
    );
  } catch (error) {
    return usuarioEmailErrorResponse(error, correlation);
  }
}
