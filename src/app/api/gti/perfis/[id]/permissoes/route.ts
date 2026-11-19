import { createAdminCorrelation } from "@/modules/admin/correlation";
import { createPerfilRuntime } from "@/modules/admin/perfis/runtime";
import { perfilErrorResponse } from "@/modules/admin/perfis/perfis.http";

type Context = { params: Promise<{ id: string }> };
export async function GET(_request: Request, context: Context) {
  const correlation = createAdminCorrelation("perfis.permissions");
  try {
    const { id } = await context.params;
    return correlation.json(await createPerfilRuntime().permissions(id));
  } catch (error) {
    return perfilErrorResponse(error, correlation);
  }
}
export async function PATCH(request: Request, context: Context) {
  const correlation = createAdminCorrelation("perfis.permissions.change");
  try {
    const { id } = await context.params;
    return correlation.json(
      await createPerfilRuntime().changePermissions(
        id,
        await request.json(),
        correlation.correlationId,
      ),
    );
  } catch (error) {
    return perfilErrorResponse(error, correlation);
  }
}
