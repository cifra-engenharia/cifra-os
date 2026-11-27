"use client";

import { Button } from "@/components/ui/button";
import { PageContainer } from "@/core/layout/page-container";

export default function CatalogoPortaisError() {
  return (
    <PageContainer>
      <h1 className="text-2xl font-semibold">
        Não foi possível carregar os portais
      </h1>
      <Button onClick={() => window.location.reload()}>Tentar novamente</Button>
    </PageContainer>
  );
}
