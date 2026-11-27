import Link from "next/link";
import { notFound } from "next/navigation";
import { IconArrowLeft } from "@tabler/icons-react";
import { PageContainer } from "@/core/layout/page-container";
import { ADMIN_NAVIGATION_PERMISSIONS } from "@/modules/admin/navigation/admin-navigation.permissions";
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
import { PortalError, visualizar } from "../portais.service";
import { PortalAcessosEditor } from "./portal-acessos-editor";

type Props = AlvoAcessos & { origem?: string | string[] };

function destinoDeVolta(
  { eixo, id, origem }: Props,
  {
    podeEditar,
    podeVerPortal,
    podeVerPerfis,
  }: {
    podeEditar: boolean;
    podeVerPortal: boolean;
    podeVerPerfis: boolean;
  },
) {
  const portais = { href: "/gti/portais", texto: "Voltar à gestão de portais" };
  const perfis = {
    href: "/gti/perfis-permissoes",
    texto: "Voltar a Perfis e Permissões",
  };
  const seletor = {
    href: "/gti/perfis-permissoes/portais",
    texto: "Voltar a Acessos por perfil",
  };

  if (origem === "portais") return portais;
  if (eixo === "portal") {
    if (origem === "portal" && podeVerPortal)
      return { href: `/gti/portais/${id}`, texto: "Voltar ao portal" };
    return portais;
  }

  if (origem === "perfis" && podeVerPerfis) return perfis;
  if (origem === "seletor" && podeEditar) return seletor;
  if (podeVerPerfis) return perfis;
  return podeEditar ? seletor : portais;
}

export async function PortalAcessosPage({ eixo, id, origem }: Props) {
  await requireAnyPermission(permissoesAcessos);
  const alvo = idAcessoSchema.safeParse(id);
  if (!alvo.success) notFound();
  const [podeEditar, podeVerPortal, podeVerPerfis] = await Promise.all([
    hasPermission(gerenciarAcessos),
    eixo === "portal" && origem === "portal" && hasPermission(visualizar),
    eixo === "perfil" &&
      hasPermission(ADMIN_NAVIGATION_PERMISSIONS.perfisVisualizar),
  ]);
  const destino = destinoDeVolta(
    { eixo, id: alvo.data, origem },
    { podeEditar, podeVerPortal, podeVerPerfis },
  );
  const selecao = await acessos
    .obter({ eixo, id: alvo.data }, podeEditar)
    .catch((error: unknown) => {
      if (error instanceof PortalError && error.status === 404) notFound();
      throw error;
    });

  return (
    <PageContainer>
      <Link
        href={destino.href}
        className="inline-flex items-center gap-2 rounded-sm text-sm font-medium text-secondary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
      >
        <IconArrowLeft aria-hidden="true" size={16} />
        {destino.texto}
      </Link>
      <PortalAcessosEditor inicial={{ selecao, podeEditar }} />
    </PageContainer>
  );
}
