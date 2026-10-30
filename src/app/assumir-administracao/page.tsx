import { redirect } from "next/navigation";
import { createSessionRuntime } from "@/modules/auth/session/runtime";
import { AssumirAdminForm } from "@/modules/admin/substituicao-admin/components/assumir-admin-form";

export default async function AssumirAdministracaoPage() {
  const access = await (await createSessionRuntime()).resolveAccess.execute();
  if (access.status !== "CANDIDATURA_ADMIN") redirect("/login");
  return (
    <main className="min-h-screen bg-background px-4 py-1">
      <AssumirAdminForm
        operacaoId={access.operacaoId}
        versao={access.versao}
        email={access.email}
        expiraEm={access.expiraEm.toISOString()}
      />
    </main>
  );
}
