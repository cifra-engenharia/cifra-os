import { requireAdminPagePermission } from "@/modules/admin/page-correlation";
import { EntregasPage } from "@/modules/admin/notificacoes/components/entregas-page";
import { REENVIO_PERMISSION } from "@/modules/admin/notificacoes/reenvios.schemas";
export const metadata = { title: "Entregas de notificações | CIFRA OS" };
export default async function Page() {
  await requireAdminPagePermission(
    "admin.dashboard.visualizar",
    "notificacoes.entregas.entrada",
  );
  await requireAdminPagePermission(
    REENVIO_PERMISSION,
    "notificacoes.entregas.page",
  );
  return <EntregasPage />;
}
