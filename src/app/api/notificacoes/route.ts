import { createAdminCorrelation } from "@/modules/admin/correlation";
import { createNotificacaoRuntime } from "@/modules/admin/notificacoes/runtime";
import { notificacaoHttpError } from "@/modules/admin/notificacoes/notificacoes.http";
import { presentNotificacao } from "@/modules/admin/notificacoes/notificacoes.presentation";
export async function GET(request: Request) {
  const correlation = createAdminCorrelation("notificacoes.list");
  try {
    const result = await createNotificacaoRuntime().listar(
      Object.fromEntries(new URL(request.url).searchParams),
    );
    return correlation.json({
      ...result,
      items: result.items.map(presentNotificacao),
    });
  } catch (error) {
    return notificacaoHttpError(error, correlation);
  }
}
