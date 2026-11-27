import { notFound } from "next/navigation";
import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";
import { PageContainer } from "@/core/layout/page-container";
import {
  requirePermission,
  hasPermission,
} from "@/modules/auth/authorization/authorization.server";
import { gerenciar, visualizar } from "@/modules/gti/portais.service";
import { PortalEditor } from "@/modules/gti/components/portal-editor";

export default async function NovoPortalPage() {
  await requirePermission(gerenciar).catch((error: unknown) => {
    if (error instanceof AuthorizationError && error.code === "ACCESS_DENIED")
      notFound();
    throw error;
  });
  return (
    <PageContainer>
      <PortalEditor podeConsultar={await hasPermission(visualizar)} />
    </PageContainer>
  );
}
