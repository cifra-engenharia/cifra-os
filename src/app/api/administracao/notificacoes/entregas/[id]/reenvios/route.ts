import { createAdminCorrelation } from "@/modules/admin/correlation";
import {
  authorizeReenvios,
  createReenvioRuntime,
} from "@/modules/admin/notificacoes/reenvios.runtime";
import { reenvioHttpError } from "@/modules/admin/notificacoes/reenvios.http";
import { getAppUrl } from "@/core/config/env-server";
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const correlation = createAdminCorrelation("notificacoes.entregas.reenviar");
  try {
    await authorizeReenvios();
    if (
      request.headers.get("origin") !== new URL(getAppUrl()).origin ||
      !request.headers
        .get("content-type")
        ?.toLowerCase()
        .startsWith("application/json")
    )
      return correlation.error("Solicitação inválida.", 403);
    const result = await createReenvioRuntime().schedule(
      (await context.params).id,
      await request.json(),
      correlation.correlationId,
    );
    return correlation.json({
      id: result.id,
      numero: result.numero,
      resultado: result.resultado ?? "AGENDADA",
    });
  } catch (error) {
    return reenvioHttpError(error, correlation);
  }
}
