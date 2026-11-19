import { createAdminCorrelation } from "@/modules/admin/correlation";
import { createPerfilRuntime } from "@/modules/admin/perfis/runtime";
import { perfilErrorResponse } from "@/modules/admin/perfis/perfis.http";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const correlation = createAdminCorrelation("perfis.permissions.preview");
  try {
    const { id } = await context.params;
    return correlation.json(
      await createPerfilRuntime().previewPermissions(id, await request.json()),
    );
  } catch (error) {
    return perfilErrorResponse(error, correlation);
  }
}
