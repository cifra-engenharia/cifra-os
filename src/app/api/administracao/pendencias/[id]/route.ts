import { createAdminCorrelation } from "@/modules/admin/correlation";
import { getAppUrl } from "@/core/config/env-server";
import { requirePermission } from "@/modules/auth/authorization/authorization.server";
import { createPendenciaRuntime } from "@/modules/admin/pendencias/runtime";
import { pendenciaHttpError } from "@/modules/admin/pendencias/pendencias.http";
import { presentPendenciaDetail } from "@/modules/admin/pendencias/pendencias.presentation";

type RouteContext = { params: Promise<{ id: string }> };
export async function GET(_request: Request, route: RouteContext) {
  const correlation = createAdminCorrelation("pendencias.detail");
  try {
    await requirePermission("admin.pendencias.visualizar");
    return correlation.json(
      presentPendenciaDetail(
        await createPendenciaRuntime().detalhar((await route.params).id),
      ),
    );
  } catch (error) {
    return pendenciaHttpError(error, correlation);
  }
}
export async function POST(request: Request, route: RouteContext) {
  const correlation = createAdminCorrelation("pendencias.update");
  try {
    await requirePermission("admin.pendencias.resolver");
    if (request.headers.get("origin") !== new URL(getAppUrl()).origin)
      return correlation.error("Origem da requisição não autorizada.", 403);
    if (
      request.headers.get("content-type")?.split(";")[0].trim() !==
      "application/json"
    )
      return correlation.error("Envie os dados em JSON.", 415);
    const body = await request.json();
    const saved = await createPendenciaRuntime().executar(
      { ...body, id: (await route.params).id },
      { requestId: correlation.correlationId },
    );
    // A permissão de escrita não concede leitura do conteúdo operacional.
    return correlation.json({ id: saved.id, versao: saved.versao });
  } catch (error) {
    return pendenciaHttpError(error, correlation);
  }
}
