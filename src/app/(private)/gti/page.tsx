import { redirect } from "next/navigation";
import { z } from "zod";
import { createAuthorizationRuntime } from "@/modules/auth/authorization/runtime";
import {
  atribuirPerfis,
  GTI_PERMISSIONS,
  gtiNavigationItems,
} from "@/modules/gti/navigation";

export default async function GtiPage({
  searchParams,
}: {
  searchParams: Promise<{ usuario?: string | string[] }>;
}) {
  const { authorization } = await createAuthorizationRuntime();
  const user = await authorization.requireAnyPermission(GTI_PERMISSIONS);
  const permissions = await authorization.resolveEffectivePermissions(user);
  const can = (code: string) => permissions.has("*") || permissions.has(code);
  const { usuario } = await searchParams;

  if (can(atribuirPerfis) && usuario !== undefined) {
    const id = z.uuid().safeParse(usuario);
    if (id.success) {
      redirect(`/gti/usuarios/${id.data}/perfis`);
    }

    const params = new URLSearchParams(
      [usuario].flat().map((valor) => ["usuario", valor]),
    );
    redirect(`/gti/usuarios?${params}`);
  }

  redirect(gtiNavigationItems(can)[0]?.href ?? "/");
}
