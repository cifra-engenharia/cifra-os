import { PortalAcessosPage } from "@/modules/gti/components/portal-acessos-page";

export default async function PortaisDoPerfil({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <PortalAcessosPage eixo="perfil" id={(await params).id} />;
}
