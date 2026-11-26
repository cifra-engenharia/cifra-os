import { CatalogoPortalDetalhe } from "@/modules/gti/components/catalogo-portal-detalhe";
import {
  entradaCatalogo,
  PaginaCatalogo,
} from "@/modules/gti/components/catalogo-portais";
import { obterPortalCatalogo } from "@/modules/gti/catalogo-portais.service";

export default async function PortalCatalogoPage({
  params,
}: {
  params: Promise<{ estado: string; area: string; portalId: string }>;
}) {
  const { estado: estadoSlug, area: areaSlug, portalId } = await params;
  const { estado, area, portal } = await obterPortalCatalogo(
    estadoSlug,
    areaSlug,
    portalId,
  );
  const caminhoEstado = "/portais/" + estado.slug;
  const caminhoArea = caminhoEstado + "/" + area.slug;
  return (
    <PaginaCatalogo
      passos={[
        entradaCatalogo,
        { nome: estado.nome, href: caminhoEstado },
        { nome: area.nome, href: caminhoArea },
        { nome: portal.nome, href: caminhoArea + "/" + portal.id },
      ]}
    >
      <CatalogoPortalDetalhe portal={portal} />
    </PaginaCatalogo>
  );
}
