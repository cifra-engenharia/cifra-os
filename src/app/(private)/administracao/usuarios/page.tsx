import { requirePermission } from "@/modules/auth/authorization/authorization.server";
import { ADMIN_NAVIGATION_PERMISSIONS } from "@/modules/admin/navigation/admin-navigation.permissions";
import { Suspense } from "react";
import { QueryPageLoading } from "@/core/query/query-page-state";
import { UsuariosQueryPage } from "@/modules/admin/usuarios/components/usuarios-query-page";

export default async function UsuariosAdministracaoPage() {
  await requirePermission(ADMIN_NAVIGATION_PERMISSIONS.usuariosVisualizar);

  return <Suspense fallback={<QueryPageLoading label="Carregando usuários" />}><UsuariosQueryPage /></Suspense>;
}
