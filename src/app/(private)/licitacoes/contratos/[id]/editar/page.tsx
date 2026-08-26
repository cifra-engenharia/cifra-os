import { ContratoEditQueryPage } from "@/modules/licitacoes/contratos/components/contrato-edit-query-page";
export default async function EditarContratoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <ContratoEditQueryPage id={(await params).id} />;
}
