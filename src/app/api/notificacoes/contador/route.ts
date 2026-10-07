import { createAdminCorrelation } from "@/modules/admin/correlation";
import { createNotificacaoRuntime } from "@/modules/admin/notificacoes/runtime";
import { notificacaoHttpError } from "@/modules/admin/notificacoes/notificacoes.http";
export async function GET() {
  const correlation = createAdminCorrelation("notificacoes.count");
  try {
    return correlation.json({
      novas: await createNotificacaoRuntime().contarNovas(),
    });
  } catch (error) {
    return notificacaoHttpError(error, correlation);
  }
}
