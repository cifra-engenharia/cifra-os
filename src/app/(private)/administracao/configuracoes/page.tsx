import { Suspense } from "react";

import { QueryPageLoading } from "@/core/query/query-page-state";
import { requirePermission } from "@/modules/auth/authorization/authorization.server";
import { ConfiguracoesQueryPage } from "@/modules/admin/configuracoes/components/configuracoes-query-page";
import { ADMIN_NAVIGATION_PERMISSIONS } from "@/modules/admin/navigation/admin-navigation.permissions";

export default async function ConfiguracoesAdministracaoPage() {
  await requirePermission(ADMIN_NAVIGATION_PERMISSIONS.configuracoesVisualizar);

  return (
    <Suspense fallback={<QueryPageLoading label="Carregando configurações" />}>
      <ConfiguracoesQueryPage />
    </Suspense>
  );
}
