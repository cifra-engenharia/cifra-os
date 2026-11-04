import { createAdminCorrelation } from "@/modules/admin/correlation";
import { requirePermissionContext } from "@/modules/auth/authorization/authorization.server";
import { createPendenciaRuntime } from "@/modules/admin/pendencias/runtime";
import { pendenciaHttpError } from "@/modules/admin/pendencias/pendencias.http";
import { presentPendencia } from "@/modules/admin/pendencias/pendencias.presentation";

export async function GET(request: Request) {
  const correlation = createAdminCorrelation("pendencias.list");
  try {
    const { user, permissions } = await requirePermissionContext(
      "admin.pendencias.visualizar",
    );
    const service = createPendenciaRuntime();
    const [result, references] = await Promise.all([
      service.listar(Object.fromEntries(new URL(request.url).searchParams)),
      service.referencias(),
    ]);
    return correlation.json({
      ...result,
      items: result.items.map(presentPendencia),
      references,
      capabilities: {
        reconciliar: user.tipoUsuario === "ADMIN",
        resolver:
          user.tipoUsuario === "ADMIN" ||
          permissions.has("admin.pendencias.resolver"),
      },
    });
  } catch (error) {
    return pendenciaHttpError(error, correlation);
  }
}
