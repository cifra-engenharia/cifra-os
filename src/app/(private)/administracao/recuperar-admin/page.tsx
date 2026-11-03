import { randomUUID } from "node:crypto";
import { PageContainer } from "@/core/layout/page-container";
import { requirePermission } from "@/modules/auth/authorization/authorization.server";
import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";
import { ADMIN_RECOVERY_PERMISSION } from "@/modules/admin/recuperacao-admin/recuperacao-admin.service";
import { createAdminRecoveryRuntime } from "@/modules/admin/recuperacao-admin/runtime";
import { RecuperarAdminForm } from "@/modules/admin/recuperacao-admin/components/recuperar-admin-form";

export const metadata = { title: "Recuperar Admin | CIFRA OS" };
export default async function RecuperarAdminPage() {
  const actor = await requirePermission(ADMIN_RECOVERY_PERMISSION);
  if (actor.tipoUsuario !== "REGULAR")
    throw new AuthorizationError("ACCESS_DENIED");
  const admin = await createAdminRecoveryRuntime().current();
  return (
    <PageContainer>
      <section>
        <h1 className="text-2xl font-semibold tracking-tight">
          Recuperar Admin
        </h1>
        {admin ? (
          <RecuperarAdminForm
            expectedAdminId={admin.id}
            requestId={randomUUID()}
          />
        ) : (
          <p className="mt-6" role="alert">
            Não há uma conta Admin disponível para recuperação. Confira a
            situação da conta antes de tentar novamente.
          </p>
        )}
      </section>
    </PageContainer>
  );
}
