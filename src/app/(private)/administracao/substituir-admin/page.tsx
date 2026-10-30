import { randomUUID } from "node:crypto";
import { requireAdmin } from "@/modules/auth/authorization/authorization.server";
import { PageContainer } from "@/core/layout/page-container";
import { createAdminTransferRuntime } from "@/modules/admin/substituicao-admin/runtime";
import { presentAdminTransfer } from "@/modules/admin/substituicao-admin/substituicao-admin.presentation";
import { SubstituirAdminForm } from "@/modules/admin/substituicao-admin/components/substituir-admin-form";

export default async function SubstituirAdminPage() {
  await requireAdmin();
  const operation = await createAdminTransferRuntime().current();
  return (
    <PageContainer>
      <section>
        <h1 className="text-2xl font-semibold tracking-tight">
          Substituir Admin
        </h1>
        <SubstituirAdminForm
          initial={presentAdminTransfer(operation)}
          novaOperacaoId={randomUUID()}
        />
      </section>
    </PageContainer>
  );
}
