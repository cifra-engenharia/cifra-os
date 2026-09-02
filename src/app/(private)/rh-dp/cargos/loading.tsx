import { PageContainer } from "@/core/layout/page-container";

export default function CargosLoading() {
  return (
    <PageContainer aria-label="Carregando cargos" className="animate-pulse">
      <div className="h-20 rounded-2xl bg-surface-strong" />
      <div className="h-20 rounded-2xl bg-surface" />
      <div className="h-80 rounded-2xl bg-surface" />
    </PageContainer>
  );
}
