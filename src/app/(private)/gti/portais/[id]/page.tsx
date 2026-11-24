import { notFound } from "next/navigation";
import { z } from "zod";
import { PageContainer } from "@/core/layout/page-container";
import {
  requirePermission,
  hasPermission,
} from "@/modules/auth/authorization/authorization.server";
import {
  gerenciar,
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
      <h1 className="text-2xl font-semibold">{portal.nome}</h1>
      <p>{portal.ativo ? "Ativo" : "Inativo"}</p>
      <PortalEditor
        key={portal.versao}
        portal={portal}
        leitura={portal.ativo || !(await hasPermission(gerenciar))}
      />
    </PageContainer>
  );
}
