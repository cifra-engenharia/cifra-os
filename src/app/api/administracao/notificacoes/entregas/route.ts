import { createAdminCorrelation } from "@/modules/admin/correlation";
import { createReenvioRuntime } from "@/modules/admin/notificacoes/reenvios.runtime";
import { reenvioHttpError } from "@/modules/admin/notificacoes/reenvios.http";
export async function GET(request: Request) {
  const correlation = createAdminCorrelation("notificacoes.entregas.list");
  try {
    return correlation.json(
      await createReenvioRuntime().list(
        Object.fromEntries(new URL(request.url).searchParams),
      ),
    );
  } catch (error) {
    return reenvioHttpError(error, correlation);
  }
}
