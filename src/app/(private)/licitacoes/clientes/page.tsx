import { Suspense } from "react";

import { QueryPageLoading } from "@/core/query/query-page-state";
import { ClientesQueryPage } from "@/modules/licitacoes/clientes/components/clientes-query-page";

export default function ClientesPage() {
  return (
    <Suspense fallback={<QueryPageLoading label="Carregando clientes" />}>
      <ClientesQueryPage />
    </Suspense>
  );
}
