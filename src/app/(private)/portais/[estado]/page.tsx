import {
  entradaCatalogo,
  PaginaCatalogo,
} from "@/modules/gti/components/catalogo-portais";
import { MapaAreasCatalogo } from "@/modules/gti/components/mapa-estados-catalogo";
import {
  areasCatalogo,
  consultarEstadoCatalogo,
} from "@/modules/gti/catalogo-portais.service";

export default async function EstadoPortaisPage({
  params,
}: {
  params: Promise<{ estado: string }>;
}) {
  const estado = await consultarEstadoCatalogo((await params).estado);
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
