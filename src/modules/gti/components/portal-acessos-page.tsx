import Link from "next/link";
import { notFound } from "next/navigation";
import { PageContainer } from "@/core/layout/page-container";
import {
  requireAnyPermission,
  hasPermission,
} from "@/modules/auth/authorization/authorization.server";
import { acessos } from "../portal-acessos.http";
import {
  gerenciarAcessos,
  idAcessoSchema,
  permissoesAcessos,
  type AlvoAcessos,
} from "../portal-acessos.service";
import { PortalError } from "../portais.service";
import { PortalAcessosEditor } from "./portal-acessos-editor";

export async function PortalAcessosPage({ eixo, id }: AlvoAcessos) {
  await requireAnyPermission(permissoesAcessos);
  const alvo = idAcessoSchema.safeParse(id);
  if (!alvo.success) notFound();
  const podeEditar = await hasPermission(gerenciarAcessos);
  const selecao = await acessos
    .obter({ eixo, id: alvo.data }, podeEditar)
    .catch((error: unknown) => {
      if (error instanceof PortalError && error.status === 404) notFound();
      throw error;
    });

  return (
    <PageContainer>
      <Link href="/gti" className="text-sm underline">
        Voltar ao GTI
      </Link>
      <PortalAcessosEditor inicial={{ selecao, podeEditar }} />
    </PageContainer>
  );
}
