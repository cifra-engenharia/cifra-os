import { createAdminCorrelation } from "@/modules/admin/correlation";
import { createPerfilRuntime } from "@/modules/admin/perfis/runtime";
import { perfilErrorResponse } from "@/modules/admin/perfis/perfis.http";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const correlation = createAdminCorrelation("perfis.status");
  try {
    const { id } = await context.params;
    return correlation.json(
      await createPerfilRuntime().changeStatus(
        id,
        await request.json(),
        correlation.correlationId,
      ),
    );
  } catch (error) {
    return perfilErrorResponse(error, correlation);
  }
}
