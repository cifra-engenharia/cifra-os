import { z } from "zod";
import { getAppUrl } from "@/core/config/env-server";
import { requireAdmin } from "@/modules/auth/authorization/authorization.server";
import { createAdminCorrelation } from "@/modules/admin/correlation";
import { createReconciliacaoRuntime } from "@/modules/admin/reconciliacao/runtime";
import { ReconciliacaoError } from "@/modules/admin/reconciliacao/reconciliacao.contracts";
import { UsuarioEmailError } from "@/modules/admin/usuarios/usuario-email.contracts";

const inspectSchema = z.strictObject({
  comando: z.literal("CONFERIR"),
  origem: z.enum(["EMAIL", "SUBSTITUICAO"]),
  operacaoId: z.uuid(),
});
function errorResponse(
  error: unknown,
  correlation: ReturnType<typeof createAdminCorrelation>,
) {
  if (error instanceof z.ZodError || error instanceof SyntaxError)
    return correlation.error("Revise a operação, a ação e a confirmação.", 400);
  if (error instanceof ReconciliacaoError)
    return correlation.error(
      error.message,
      error.code === "NEGADO"
        ? 403
        : error.code === "NAO_ENCONTRADO"
          ? 404
          : 409,
    );
  if (error instanceof UsuarioEmailError)
    return correlation.error(
      "A operação de e-mail está em andamento. Aguarde e confira novamente.",
      409,
    );
  return correlation.privateError(error);
}
export async function GET(request: Request) {
  const correlation = createAdminCorrelation("reconciliacao.list");
  try {
    await requireAdmin();
    return correlation.json(
      await createReconciliacaoRuntime().list(
        new URL(request.url).searchParams.get("pagina") ?? 1,
      ),
    );
  } catch (error) {
    return errorResponse(error, correlation);
  }
}
export async function POST(request: Request) {
  const correlation = createAdminCorrelation("reconciliacao.execute");
  try {
    await requireAdmin();
    // Cookie-authenticated mutation: require an explicit same-origin browser request.
    if (
      request.headers.get("origin") !== new URL(getAppUrl()).origin ||
      !request.headers.get("content-type")?.startsWith("application/json")
    )
      return correlation.error("Origem da solicitação inválida.", 403);
    const input = await request.json();
    const runtime = createReconciliacaoRuntime();
    if (input?.comando === "CONFERIR") {
      const data = inspectSchema.parse(input);
      return correlation.json(
        await runtime.inspect(data.origem, data.operacaoId),
      );
    }
    return correlation.json(
      await runtime.execute(input, correlation.correlationId),
    );
  } catch (error) {
    return errorResponse(error, correlation);
  }
}
