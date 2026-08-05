import { requirePermissionContext } from "@/modules/auth/authorization/authorization.server";
import { CARGO_PERMISSIONS } from "@/modules/rh/cargos/cargos.permissions";
import { CargosPageContent } from "@/modules/rh/cargos/components/cargos-page-content";
import { createCargoRuntime } from "@/modules/rh/cargos/runtime";

type CargosPageProps = {
  searchParams: Promise<{
    busca?: string;
    status?: string;
    pagina?: string;
  }>;
};

export default async function CargosPage({ searchParams }: CargosPageProps) {
  const { user, permissions } = await requirePermissionContext(
    CARGO_PERMISSIONS.visualizar,
  );
  const params = await searchParams;
  const result = await createCargoRuntime().cargos.list(params);
  const isAdmin = user.tipoUsuario === "ADMIN";
  const can = (permission: string) => isAdmin || permissions.has(permission);

  return (
    <CargosPageContent
      items={result.items.map((cargo) => ({
        id: cargo.id,
        nome: cargo.nome,
        categoria: cargo.categoria,
        ativo: cargo.ativo,
        versao: cargo.versao,
      }))}
      total={result.total}
      pagina={result.pagina}
      totalPages={result.totalPages}
      busca={result.filters.busca}
      status={result.filters.status}
      capabilities={{
        criar: can(CARGO_PERMISSIONS.criar),
        editar: can(CARGO_PERMISSIONS.editar),
        inativar: can(CARGO_PERMISSIONS.inativar),
        reativar: can(CARGO_PERMISSIONS.reativar),
      }}
    />
  );
}
