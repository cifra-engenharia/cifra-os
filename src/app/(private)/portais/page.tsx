import { PaginaCatalogo } from "@/modules/gti/components/catalogo-portais";
import { MapaEstadosCatalogo } from "@/modules/gti/components/mapa-estados-catalogo";
import { estadosCatalogo } from "@/modules/gti/catalogo-portais.service";
import { requireLotacao } from "@/modules/auth/lotacao/lotacao.server";

export default async function PortaisPage() {
  const { ufLotacao } = await requireLotacao();

  return (
    <PaginaCatalogo
      titulo="Portais"
      descricao={
        ufLotacao
          ? "Selecione o estado da sua lotação no mapa ou na lista."
          : "Escolha no mapa ou na lista."
      }
    >
      <MapaEstadosCatalogo estados={estadosCatalogo} ufLotacao={ufLotacao} />
    </PaginaCatalogo>
  );
}
