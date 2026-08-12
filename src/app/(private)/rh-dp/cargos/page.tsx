import { Suspense } from "react";

import { QueryPageLoading } from "@/core/query/query-page-state";
import { CargosQueryPage } from "@/modules/rh/cargos/components/cargos-query-page";

export default function CargosPage() {
  return (
    <Suspense fallback={<QueryPageLoading label="Carregando cargos" />}>
      <CargosQueryPage />
    </Suspense>
  );
}
