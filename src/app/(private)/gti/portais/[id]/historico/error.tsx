"use client";

import { Button } from "@/components/ui/button";
import { PageContainer } from "@/core/layout/page-container";

export default function ErroHistorico({ reset }: { reset: () => void }) {
  return (
    <PageContainer>
      <h1 className="text-2xl font-semibold">Histórico do portal</h1>
      <p role="alert">O histórico não pôde ser carregado.</p>
      <Button variant="outline" onClick={reset}>
        Tentar novamente
      </Button>
    </PageContainer>
  );
}
