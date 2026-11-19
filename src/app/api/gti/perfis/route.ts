import { requirePermissionContext } from "@/modules/auth/authorization/authorization.server";
import { createAdminCorrelation } from "@/modules/admin/correlation";
import { createPerfilRuntime } from "@/modules/admin/perfis/runtime";
import { perfilErrorResponse } from "@/modules/admin/perfis/perfis.http";

export async function GET(request: Request) {
  const correlation = createAdminCorrelation("perfis.list");
  try {
    const { user, permissions } = await requirePermissionContext(
      "admin.perfis.visualizar",
    );
    const result = await createPerfilRuntime().list(
      Object.fromEntries(new URL(request.url).searchParams),
    );
    const can = (permission: string) =>
      user.tipoUsuario === "ADMIN" || permissions.has(permission);
    return correlation.json({
      ...result,
      capabilities: {
        gerenciar: can("admin.perfis.gerenciar"),
        alterarStatus: can("admin.perfis.alterar_status"),
        gerenciarPermissoes: can("admin.perfis.gerenciar_permissoes"),
      },
    });
  } catch (error) {
    return perfilErrorResponse(error, correlation);
  }
}
export async function POST(request: Request) {
  const correlation = createAdminCorrelation("perfis.create");
  try {
    return correlation.json(
      await createPerfilRuntime().create(
        await request.json(),
        correlation.correlationId,
      ),
      { status: 201 },
    );
  } catch (error) {
    return perfilErrorResponse(error, correlation);
  }
}
