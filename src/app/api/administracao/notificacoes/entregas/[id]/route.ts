import { createAdminCorrelation } from "@/modules/admin/correlation";
import { createReenvioRuntime } from "@/modules/admin/notificacoes/reenvios.runtime";
import { reenvioHttpError } from "@/modules/admin/notificacoes/reenvios.http";
export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const correlation = createAdminCorrelation("notificacoes.entregas.detail");
  try {
    return correlation.json(
      await createReenvioRuntime().detail((await context.params).id),
    );
  } catch (error) {
    return reenvioHttpError(error, correlation);
  }
}
