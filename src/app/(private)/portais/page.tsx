import { PaginaCatalogo } from "@/modules/gti/components/catalogo-portais";
import { MapaEstadosCatalogo } from "@/modules/gti/components/mapa-estados-catalogo";
import { estadosCatalogo } from "@/modules/gti/catalogo-portais.service";
import { redirect } from "next/navigation";
import { estadosLotacao } from "@/core/lotacao/estados";
import { requireLotacao } from "@/modules/auth/lotacao/lotacao.server";

export default async function PortaisPage() {
  const { ufLotacao } = await requireLotacao();
  if (ufLotacao) redirect("/portais/" + estadosLotacao[ufLotacao].slug);

  return (
    <PaginaCatalogo titulo="Portais" descricao="Escolha no mapa ou na lista.">
      <MapaEstadosCatalogo estados={estadosCatalogo} />
    </PaginaCatalogo>
  );
}
