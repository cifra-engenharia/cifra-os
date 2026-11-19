import { requireAdminPagePermission } from "@/modules/admin/page-correlation";
import { AtribuicoesUsuario } from "@/modules/gti/components/usuario-perfis-editor";

export default async function AtribuicoesPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAdminPagePermission(
    "admin.usuarios.gerenciar_perfis",
    "gti.atribuicoes",
  );
  const { id } = await params;
  return <AtribuicoesUsuario id={id} />;
}
