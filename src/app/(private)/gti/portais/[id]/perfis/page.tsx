import { PortalAcessosPage } from "@/modules/gti/components/portal-acessos-page";

export default async function PerfisDoPortal({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <PortalAcessosPage eixo="portal" id={(await params).id} />;
}
