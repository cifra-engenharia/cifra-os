import { Suspense } from "react";

import { QueryPageLoading } from "@/core/query/query-page-state";
import { AuditoriaQueryPage } from "@/modules/licitacoes/auditoria/components/auditoria-query-page";

export default function AuditoriaPage() {
  return (
    <Suspense
      fallback={<QueryPageLoading label="Carregando auditoria de Licitações" />}
    >
      <AuditoriaQueryPage />
    </Suspense>
  );
}
