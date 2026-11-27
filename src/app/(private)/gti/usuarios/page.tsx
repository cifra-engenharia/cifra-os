import { redirect } from "next/navigation";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageContainer } from "@/core/layout/page-container";
import { ADMIN_NAVIGATION_PERMISSIONS } from "@/modules/admin/navigation/admin-navigation.permissions";
import { requireAdminPagePermission } from "@/modules/admin/page-correlation";
import { hasPermission } from "@/modules/auth/authorization/authorization.server";
import { atribuirPerfis } from "@/modules/gti/navigation";

export default async function SelecionarUsuarioPage({
  searchParams,
}: {
  searchParams: Promise<{ usuario?: string | string[] }>;
}) {
  await requireAdminPagePermission(
    atribuirPerfis,
    "gti.atribuicoes.selecionar",
  );
  const { usuario } = await searchParams;
  const id = z.uuid().safeParse(usuario);
  if (id.success) {
    redirect(`/gti/usuarios/${id.data}/perfis`);
  }
  if (await hasPermission(ADMIN_NAVIGATION_PERMISSIONS.usuariosVisualizar)) {
    redirect("/administracao/usuarios");
  }

  return (
    <PageContainer>
      <h1 className="text-3xl font-semibold tracking-tight">
        Atribuir perfis a um usuário
      </h1>
      <form
        action="/gti/usuarios"
        className="max-w-xl space-y-4 rounded-2xl border border-border bg-surface p-5"
      >
        <div className="space-y-1.5">
          <label className="text-sm font-medium" htmlFor="usuario">
            ID do usuário
          </label>
          <Input
            id="usuario"
            name="usuario"
            required
            defaultValue={typeof usuario === "string" ? usuario : undefined}
            aria-invalid={usuario !== undefined || undefined}
            aria-describedby={
              usuario !== undefined ? "usuario-erro" : undefined
            }
          />
          {usuario !== undefined && (
            <p
              id="usuario-erro"
              role="alert"
              className="text-sm text-danger-foreground"
            >
              Informe um ID de usuário válido.
            </p>
          )}
        </div>
        <Button type="submit">Abrir atribuições</Button>
      </form>
    </PageContainer>
  );
}
