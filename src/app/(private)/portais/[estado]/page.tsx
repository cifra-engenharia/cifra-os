import {
  entradaCatalogo,
  PaginaCatalogo,
} from "@/modules/gti/components/catalogo-portais";
import { MapaAreasCatalogo } from "@/modules/gti/components/mapa-estados-catalogo";
import {
  areasCatalogo,
  estadoCatalogo,
} from "@/modules/gti/catalogo-portais.service";

export default async function EstadoPortaisPage({
  params,
}: {
  params: Promise<{ estado: string }>;
}) {
  const estado = estadoCatalogo((await params).estado);
  const caminho = "/portais/" + estado.slug;

  return (
    <PaginaCatalogo
      passos={[entradaCatalogo, { nome: estado.nome, href: caminho }]}
      titulo={estado.nome}
      descricao="Escolha uma área para consultar os portais."
    >
      <MapaAreasCatalogo estado={estado} areas={areasCatalogo} />
    </PaginaCatalogo>
  );
}
