import { PortalAcessosPage } from "@/modules/gti/components/portal-acessos-page";

export default async function PerfisDoPortal({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ origem?: string | string[] }>;
}) {
  const [{ id }, { origem }] = await Promise.all([params, searchParams]);
  return <PortalAcessosPage eixo="portal" id={id} origem={origem} />;
}
