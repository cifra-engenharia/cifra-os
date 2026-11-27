import { ADMIN_NAVIGATION_PERMISSIONS } from "@/modules/admin/navigation/admin-navigation.permissions";
import { gerenciarAcessos } from "./portal-acessos.service";
import { gerenciar, visualizar } from "./portais.service";

export const atribuirPerfis = "admin.usuarios.gerenciar_perfis";
const perfisVisualizar = ADMIN_NAVIGATION_PERMISSIONS.perfisVisualizar;
const portaisPermissions = [visualizar, gerenciar, gerenciarAcessos] as const;

export const GTI_PERMISSIONS = [
  ...portaisPermissions,
  perfisVisualizar,
  atribuirPerfis,
] as const;

export function gtiNavigationItems(can: (permission: string) => boolean) {
  const items: { label: string; href: string }[] = [];

  if (portaisPermissions.some(can)) {
    items.push({ label: "Gestão de portais", href: "/gti/portais" });
  }

  const perfilHref = can(perfisVisualizar)
    ? "/gti/perfis-permissoes"
    : can(gerenciarAcessos)
      ? "/gti/perfis-permissoes/portais"
      : can(atribuirPerfis)
        ? "/gti/usuarios"
        : null;
  if (perfilHref) {
    items.push({ label: "Perfis e Permissões", href: perfilHref });
  }
  if (can(perfisVisualizar) && can(atribuirPerfis)) {
    items.push({ label: "Atribuir perfis", href: "/gti/usuarios" });
  }

  return items;
}
