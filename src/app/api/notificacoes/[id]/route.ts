import { createAdminCorrelation } from "@/modules/admin/correlation";
import { createNotificacaoRuntime } from "@/modules/admin/notificacoes/runtime";
import { notificacaoHttpError } from "@/modules/admin/notificacoes/notificacoes.http";
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const correlation = createAdminCorrelation("notificacoes.update");
  try {
    const { id } = await context.params;
    const result = await createNotificacaoRuntime().alterar(
      id,
      await request.json(),
      { requestId: correlation.correlationId },
    );
    return correlation.json({ id: result.id, status: result.status });
  } catch (error) {
    return notificacaoHttpError(error, correlation);
  }
}
