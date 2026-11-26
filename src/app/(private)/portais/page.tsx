import { PaginaCatalogo } from "@/modules/gti/components/catalogo-portais";
import { MapaEstadosCatalogo } from "@/modules/gti/components/mapa-estados-catalogo";
import { estadosCatalogo } from "@/modules/gti/catalogo-portais.service";

export default function PortaisPage() {
  return (
    <PaginaCatalogo titulo="Portais" descricao="Escolha no mapa ou na lista.">
      <MapaEstadosCatalogo estados={estadosCatalogo} />
    </PaginaCatalogo>
  );
}
