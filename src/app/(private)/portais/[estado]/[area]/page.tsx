import {
  entradaCatalogo,
  ListaCatalogo,
  PaginaCatalogo,
} from "@/modules/gti/components/catalogo-portais";
import { listarPortaisCatalogo } from "@/modules/gti/catalogo-portais.service";

export default async function AreaPortaisPage({
  params,
}: {
  params: Promise<{ estado: string; area: string }>;
}) {
  const { estado: estadoSlug, area: areaSlug } = await params;
  const { estado, area, portais } = await listarPortaisCatalogo(
    estadoSlug,
    areaSlug,
  );
  const caminhoEstado = "/portais/" + estado.slug;
  const caminhoArea = caminhoEstado + "/" + area.slug;
  return (
    <PaginaCatalogo
      passos={[
        entradaCatalogo,
        { nome: estado.nome, href: caminhoEstado },
        { nome: area.nome, href: caminhoArea },
      ]}
      titulo={area.nome}
    >
      <ListaCatalogo portais={portais} caminho={caminhoArea} />
    </PaginaCatalogo>
  );
}
