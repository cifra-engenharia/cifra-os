import { Suspense } from "react";

import { QueryPageLoading } from "@/core/query/query-page-state";
import { ContratosQueryPage } from "@/modules/licitacoes/contratos/components/contratos-query-page";

export default function ContratosPage() {
  return (
    <Suspense fallback={<QueryPageLoading label="Carregando contratos" />}>
      <ContratosQueryPage />
    </Suspense>
  );
}
