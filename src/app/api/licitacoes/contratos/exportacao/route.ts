import {
  privateApiError,
  privateApiJson,
} from "@/core/http/private-api-response";
import { requireAllPermissions } from "@/modules/auth/authorization/authorization.server";
import {
  csvFilename,
  serializeContratosCsv,
} from "@/modules/licitacoes/contratos/contratos.csv";
import { ContratoError } from "@/modules/licitacoes/contratos/contratos.errors";
import { CONTRATO_PERMISSIONS } from "@/modules/licitacoes/contratos/contratos.permissions";
import { createContratoRuntime } from "@/modules/licitacoes/contratos/runtime";

export async function GET(request: Request) {
  try {
    await requireAllPermissions([
      CONTRATO_PERMISSIONS.visualizar,
      CONTRATO_PERMISSIONS.visualizarValores,
    ]);
    const input = Object.fromEntries(new URL(request.url).searchParams);
    const items = await createContratoRuntime().contratos.export(input);
    const csv = `\uFEFF${serializeContratosCsv(items)}`;

    return new Response(csv, {
      headers: {
        "Cache-Control": "private, no-store",
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${csvFilename()}"`,
      },
    });
  } catch (error) {
    if (
      error instanceof ContratoError &&
      error.code === "CONTRATO_EXPORTACAO_LIMITE_EXCEDIDO"
    ) {
      return privateApiJson({ mensagem: error.message }, { status: 422 });
    }
    return privateApiError(error);
  }
}
