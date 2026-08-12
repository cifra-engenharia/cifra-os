import { Suspense } from "react";

import { QueryPageLoading } from "@/core/query/query-page-state";
import { FuncionariosQueryPage } from "@/modules/rh/funcionarios/components/funcionarios-query-page";

export default function FuncionariosPage() {
  return (
    <Suspense fallback={<QueryPageLoading label="Carregando funcionários" />}>
      <FuncionariosQueryPage />
    </Suspense>
  );
}
