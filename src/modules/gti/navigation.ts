import { ADMIN_NAVIGATION_PERMISSIONS } from "@/modules/admin/navigation/admin-navigation.permissions";
import { gerenciarAcessos } from "./portal-acessos.service";
import { gerenciar, visualizar } from "./portais.service";

export const atribuirPerfis = "admin.usuarios.gerenciar_perfis";
export const NOME_PERFIL_PORTAIS_BASICOS = "Portais básicos";
const usuariosVisualizar = ADMIN_NAVIGATION_PERMISSIONS.usuariosVisualizar;
const perfisVisualizar = ADMIN_NAVIGATION_PERMISSIONS.perfisVisualizar;
const portaisPermissions = [visualizar, gerenciar, gerenciarAcessos] as const;

export const GTI_PERMISSIONS = [
  ...portaisPermissions,
  perfisVisualizar,
  atribuirPerfis,
  usuariosVisualizar,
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
      : null;
  if (perfilHref) {
    items.push({ label: "Perfis e Permissões", href: perfilHref });
  }
  if (can(usuariosVisualizar) || can(atribuirPerfis)) {
    items.push({ label: "Usuários", href: "/gti/usuarios" });
  }

  return items;
}
