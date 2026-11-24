import { parametrosListaUsuarios } from "@/modules/admin/usuarios/usuarios-lista-parametros";
import { requireAdminPagePermission } from "@/modules/admin/page-correlation";
import { hasPermission } from "@/modules/auth/authorization/authorization.server";
import { AtribuicoesUsuario } from "@/modules/gti/components/usuario-perfis-editor";

export default async function AtribuicoesPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdminPagePermission(
    "admin.usuarios.gerenciar_perfis",
    "gti.atribuicoes",
  );
  const { id } = await params;
  const filtros = await searchParams;
  const { origem } = filtros;
  return (
    <AtribuicoesUsuario
      id={id}
      filtros={parametrosListaUsuarios(filtros).toString()}
      origem={
        origem === "administracao" &&
        (await hasPermission("admin.usuarios.visualizar"))
          ? "administracao"
          : "gti"
      }
    />
  );
}
