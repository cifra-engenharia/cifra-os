import { requireAdminPagePermission } from "@/modules/admin/page-correlation";
import { PerfisPage } from "@/modules/gti/components/perfis-page";
import { ADMIN_NAVIGATION_PERMISSIONS } from "@/modules/admin/navigation/admin-navigation.permissions";
import {
  hasAnyPermission,
  hasPermission,
} from "@/modules/auth/authorization/authorization.server";
import { permissoesAcessos } from "@/modules/gti/portal-acessos.service";
import { atribuirPerfis } from "@/modules/gti/navigation";

export default async function PerfisPermissoesPage() {
  await requireAdminPagePermission(
    ADMIN_NAVIGATION_PERMISSIONS.perfisVisualizar,
    "perfis.page",
  );

  const [podeConsultarAcessos, podeAtribuirPerfis] = await Promise.all([
    hasAnyPermission(permissoesAcessos),
    hasPermission(atribuirPerfis),
  ]);
  return (
    <PerfisPage
      podeConsultarAcessos={podeConsultarAcessos}
      podeAtribuirPerfis={podeAtribuirPerfis}
    />
  );
}
