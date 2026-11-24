import { redirect } from "next/navigation";
import { z } from "zod";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { PageContainer } from "@/core/layout/page-container";
import { createAuthorizationRuntime } from "@/modules/auth/authorization/runtime";
import { GTI_PERMISSIONS } from "@/modules/gti/navigation";
import { gerenciarAcessos } from "@/modules/gti/portal-acessos.service";

export default async function GtiPage({
  searchParams,
}: {
  searchParams: Promise<{ usuario?: string }>;
}) {
  const { authorization } = await createAuthorizationRuntime();
  const user = await authorization.requireAnyPermission(GTI_PERMISSIONS);
  const permissions = await authorization.resolveEffectivePermissions(user);
  const can = (code: string) => permissions.has("*") || permissions.has(code);
  const { usuario } = await searchParams;
  if (
    can("admin.usuarios.gerenciar_perfis") &&
    z.uuid().safeParse(usuario).success
  ) {
    redirect(`/gti/usuarios/${usuario}/perfis`);
  }
  return (
    <PageContainer>
      <h1 className="text-2xl font-semibold">GTI</h1>
      {(can("portais.administracao.visualizar") ||
        can("portais.administracao.gerenciar") ||
        can(gerenciarAcessos)) && (
        <Link className="block underline" href="/gti/portais">
          Gestão de portais
        </Link>
      )}
      {can("admin.perfis.visualizar") && (
        <Link className="block underline" href="/gti/perfis-permissoes">
          Perfis e Permissões
        </Link>
      )}
      {can(gerenciarAcessos) && !can("admin.perfis.visualizar") && (
        <Link className="block underline" href="/gti/perfis-permissoes/portais">
          Acessos por perfil
        </Link>
      )}
      {can("admin.usuarios.gerenciar_perfis") &&
        (can("admin.usuarios.visualizar") ? (
          <Link className="block underline" href="/administracao/usuarios">
            Selecionar usuário para atribuir perfis
          </Link>
        ) : (
          <form action="/gti" className="max-w-md space-y-3">
            <label htmlFor="usuario">
              ID do usuário para atribuição de perfis
            </label>
            <Input
              id="usuario"
              name="usuario"
              required
              defaultValue={usuario}
            />
            {usuario && <p role="alert">Informe um ID de usuário válido.</p>}
            <Button type="submit">Abrir atribuições</Button>
          </form>
        ))}
    </PageContainer>
  );
}
