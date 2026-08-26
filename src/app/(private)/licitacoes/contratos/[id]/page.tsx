import { ContratoDetailQueryPage } from "@/modules/licitacoes/contratos/components/contrato-detail-query-page";

export default async function ContratoDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <ContratoDetailQueryPage id={id} />;
}
