import { PageContainer } from "@/core/layout/page-container";

export default function CargosLoading() {
  return (
    <PageContainer aria-label="Carregando cargos" className="animate-pulse">
      <div className="h-20 rounded-2xl bg-slate-200" />
      <div className="h-20 rounded-2xl bg-white" />
      <div className="h-80 rounded-2xl bg-white" />
    </PageContainer>
  );
}
