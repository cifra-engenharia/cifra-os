import { notFound } from "next/navigation";
import { z } from "zod";
import { PageContainer } from "@/core/layout/page-container";
import {
  requirePermission,
  hasPermission,
} from "@/modules/auth/authorization/authorization.server";
import {
  gerenciar,
  alterarStatus,
  visualizar,
  PortalError,
} from "@/modules/gti/portais.service";
import { portais } from "@/modules/gti/portais.http";
import { PortalEditor } from "@/modules/gti/components/portal-editor";
export default async function PortalPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermission(visualizar);
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const portal = await portais.obter(id).catch((error) => {
    if (error instanceof PortalError && error.status === 404) notFound();
    throw error;
  });
  return (
    <PageContainer>
      <PortalEditor
        portal={portal}
        leitura={!(await hasPermission(gerenciar))}
        podeAlterarStatus={await hasPermission(alterarStatus)}
      />
    </PageContainer>
  );
}
