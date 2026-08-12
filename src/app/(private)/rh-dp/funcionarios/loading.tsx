import { PageContainer } from "@/core/layout/page-container";

export default function FuncionariosLoading() {
  return (
    <PageContainer
      aria-label="Carregando funcionários"
      className="animate-pulse"
    >
      <div className="h-20 rounded-2xl bg-slate-200" />
      <div className="h-28 rounded-2xl bg-white" />
      <div className="h-96 rounded-2xl bg-white" />
    </PageContainer>
  );
}
