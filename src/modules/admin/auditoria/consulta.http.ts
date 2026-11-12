import "server-only";
import { createAdminCorrelation } from "../correlation";
import { requirePermission } from "@/modules/auth/authorization/authorization.server";
import {
  AUDITORIA_PERMISSION,
  AuditExportLimitError,
} from "./consulta.service";
import { RetencaoHistoryError } from "./retencao.service";
import { createAuditQueryRuntime } from "./runtime";

export async function auditGet(
  request: Request,
  mode: "list" | "detail" | "export",
  id?: string,
) {
  const correlation = createAdminCorrelation(`auditoria.${mode}`);
  try {
    await requirePermission(AUDITORIA_PERMISSION);
    const service = createAuditQueryRuntime();
    const input = Object.fromEntries(new URL(request.url).searchParams);
    if (mode === "detail") {
      const item = await service.detail(id ?? "");
      return item
        ? correlation.json(item)
        : correlation.error("Evento não encontrado.", 404);
    }
    if (mode === "list") return correlation.json(await service.list(input));
    const csv = await service.export(input);
    correlation.log("completed", 200);
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition":
          'attachment; filename="auditoria-administrativa.csv"',
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "X-Correlation-ID": correlation.correlationId,
      },
    });
  } catch (error) {
    if (error instanceof AuditExportLimitError)
      return correlation.error(error.message, 422);
    if (error instanceof RetencaoHistoryError)
      return correlation.error(
        "Não foi possível classificar a retenção da auditoria. Informe a correlação ao suporte.",
        500,
      );
    return correlation.privateError(error);
  }
}
