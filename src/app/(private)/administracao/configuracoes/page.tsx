import { Suspense } from "react";

import { QueryPageLoading } from "@/core/query/query-page-state";
import { requireAdminPagePermission } from "@/modules/admin/page-correlation";
import { ConfiguracoesQueryPage } from "@/modules/admin/configuracoes/components/configuracoes-query-page";
import { ADMIN_NAVIGATION_PERMISSIONS } from "@/modules/admin/navigation/admin-navigation.permissions";

export default async function ConfiguracoesAdministracaoPage() {
  await requireAdminPagePermission(
    ADMIN_NAVIGATION_PERMISSIONS.configuracoesVisualizar,
    "configuracoes.page",
  );

  return (
    <Suspense fallback={<QueryPageLoading label="Carregando configurações" />}>
      <ConfiguracoesQueryPage />
    </Suspense>
  );
}
