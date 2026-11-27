import { requireAdminPagePermission } from "@/modules/admin/page-correlation";
import { PerfisPage } from "@/modules/gti/components/perfis-page";
import { ADMIN_NAVIGATION_PERMISSIONS } from "@/modules/admin/navigation/admin-navigation.permissions";
import { hasAnyPermission } from "@/modules/auth/authorization/authorization.server";
import { permissoesAcessos } from "@/modules/gti/portal-acessos.service";

export default async function PerfisPermissoesPage() {
  await requireAdminPagePermission(
    ADMIN_NAVIGATION_PERMISSIONS.perfisVisualizar,
    "perfis.page",
  );

  const podeConsultarAcessos = await hasAnyPermission(permissoesAcessos);
  return <PerfisPage podeConsultarAcessos={podeConsultarAcessos} />;
}
