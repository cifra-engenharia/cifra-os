"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

import {
  IconChevronRight,
  IconLayoutSidebarLeftCollapse,
  IconLayoutSidebarLeftExpand,
  IconMenu2,
  IconSelector,
  IconX,
} from "@tabler/icons-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { IncorporacaoBanner } from "@/modules/auth/incorporacao/incorporacao.client";
import { gtiNavigationItems } from "@/modules/gti/navigation";
import { CifraLogo } from "@/components/brand/cifra-logo";
import { UsuarioAvatar } from "@/components/ui/usuario-avatar";
import { EditarPerfilDialog } from "@/modules/perfil/components/editar-perfil-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Drawer } from "@/components/godui/drawer";
import { QueryProvider } from "@/core/query/query-provider";
import { PresencaProvider } from "@/modules/mapa-usuarios/components/presenca-tracker";
import { NotificacaoBell } from "@/modules/admin/notificacoes/components/notificacao-bell";
import { useTheme } from "@/core/theme/theme-provider";
import { logoutAction as defaultLogoutAction } from "@/modules/auth/login/actions/login.actions";
import { ADMIN_NAVIGATION_PERMISSIONS } from "@/modules/admin/navigation/admin-navigation.permissions";
import { AUDITORIA_LICITACOES_PERMISSIONS } from "@/modules/licitacoes/auditoria/auditoria.permissions";
import { CLIENTE_PERMISSIONS } from "@/modules/licitacoes/clientes/clientes.permissions";
import { CONTRATO_PERMISSIONS } from "@/modules/licitacoes/contratos/contratos.permissions";
import { CARGO_PERMISSIONS } from "@/modules/rh/cargos/cargos.permissions";
import { FUNCIONARIO_PERMISSIONS } from "@/modules/rh/funcionarios/funcionarios.permissions";
import { BuscaGlobal } from "@/modules/busca/busca-global";
import type { ResultadoBusca } from "@/modules/busca/busca";

export type AuthenticatedUserPresentation = {
  identificacao: string;
  tipoUsuario: "ADMIN" | "REGULAR";
  somentePortais?: boolean;
  nome?: string | null;
  fotoId?: string | null;
};

type AuthenticatedLayoutProps = {
  children: ReactNode;
  user: AuthenticatedUserPresentation;
  permissions?: readonly string[];
  logoutAction?: () => Promise<void>;
  incorporatedEmail?: string;
};

type NavigationItem = {
  label: string;
  emoji: string;
  href?: string;
  sectionPath?: string;
  children?: Array<{ label: string; href?: string }>;
};

type CompactFlyoutState = {
  label: string;
  left: number;
  top: number;
};

const inicioNavigationItem = {
  label: "Início",
  href: "/",
  emoji: "🗺️",
};

const calendarioItem = { label: "Calendário", href: "/calendario", emoji: "📅" };
const enderecosNavigationItem = {label:"Endereços",href:"/enderecos",emoji:"📍"}
const portaisNavigationItem = {
  label: "Portais",
  href: "/portais",
  emoji: "🌐",
};

function navigationItemsForPermissions(
  permissions: readonly string[],
  isAdmin: boolean,
  somentePortais: boolean,
): NavigationItem[] {
  if (somentePortais) return [inicioNavigationItem, calendarioItem, portaisNavigationItem,enderecosNavigationItem];
  const permissionSet = new Set(permissions);
  const hasPermission = (permission: string) =>
    permissionSet.has("*") || permissionSet.has(permission);
  const rhChildren = [
    hasPermission(FUNCIONARIO_PERMISSIONS.visualizar)
      ? { label: "Funcionários", href: "/rh-dp/funcionarios" }
      : null,
    hasPermission(CARGO_PERMISSIONS.visualizar)
      ? { label: "Cargos", href: "/rh-dp/cargos" }
      : null,
  ].filter((item): item is { label: string; href: string } => item !== null);
  if (hasPermission("rh.setores.visualizar"))
    rhChildren.push({ label: "Setores", href: "/rh-dp/setores" });
  const licitacoesChildren = [
    hasPermission(CONTRATO_PERMISSIONS.visualizar)
      ? { label: "Contratos", href: "/licitacoes/contratos" }
      : null,
    hasPermission(CLIENTE_PERMISSIONS.visualizar)
      ? { label: "Clientes", href: "/licitacoes/clientes" }
      : null,
    hasPermission(AUDITORIA_LICITACOES_PERMISSIONS.visualizar)
      ? { label: "Auditoria", href: "/licitacoes/auditoria" }
      : null,
  ].filter((item): item is { label: string; href: string } => item !== null);
  const gtiChildren = gtiNavigationItems(hasPermission);

  const adminChildren = [
    !isAdmin && hasPermission(ADMIN_NAVIGATION_PERMISSIONS.adminRecuperar)
      ? { label: "Recuperar Admin", href: "/administracao/recuperar-admin" }
      : null,
    isAdmin
      ? { label: "Substituir Admin", href: "/administracao/substituir-admin" }
      : null,
    hasPermission(ADMIN_NAVIGATION_PERMISSIONS.dashboardVisualizar)
      ? { label: "Dashboard", href: "/administracao" }
      : null,
    hasPermission(ADMIN_NAVIGATION_PERMISSIONS.auditoriaGerenciar)
      ? { label: "Auditoria", href: "/administracao/auditoria" }
      : null,
    hasPermission(ADMIN_NAVIGATION_PERMISSIONS.pendenciasVisualizar)
      ? {
          label: "Pendências Administrativas",
          href: "/administracao/pendencias",
        }
      : null,
    hasPermission(ADMIN_NAVIGATION_PERMISSIONS.configuracoesVisualizar)
      ? { label: "Configurações", href: "/administracao/configuracoes" }
      : null,
    hasPermission("admin.secrets.gerenciar")
      ? { label: "Secrets", href: "/administracao/secrets" }
      : null,
    hasPermission(ADMIN_NAVIGATION_PERMISSIONS.dashboardVisualizar) &&
    hasPermission("admin.notificacoes.reenviar")
      ? {
          label: "Entregas de notificações",
          href: "/administracao/notificacoes/entregas",
        }
      : null,
  ].filter((item): item is { label: string; href: string } => item !== null);

  const administrationItem =
    hasPermission(ADMIN_NAVIGATION_PERMISSIONS.dashboardVisualizar) ||
    (!isAdmin && hasPermission(ADMIN_NAVIGATION_PERMISSIONS.adminRecuperar))
      ? {
          label: "Administração",
          emoji: "🛡️",
          children: adminChildren,
        }
      : null;

  const navigationItems: NavigationItem[] = [
    inicioNavigationItem,
    calendarioItem,
    portaisNavigationItem,
    enderecosNavigationItem,
    ...(licitacoesChildren.length > 0
      ? [
          {
            label: "Licitações",
            emoji: "📄",
            children: licitacoesChildren,
          },
        ]
      : []),
    ...(rhChildren.length > 0
      ? [{ label: "RH/DP", emoji: "👥", children: rhChildren }]
      : []),
    ...(gtiChildren.length > 0
      ? [
          {
            label: "GTI",
            emoji: "🔐",
            sectionPath: "/gti",
            children: gtiChildren,
          },
        ]
      : []),
    ...(administrationItem ? [administrationItem] : []),
  ];

  return navigationItems;
}

function hasActiveSubitem(item: NavigationItem, pathname: string) {
  if (item.sectionPath) {
    return (
      pathname === item.sectionPath ||
      pathname.startsWith(`${item.sectionPath}/`)
    );
  }

  return item.children?.some((child) => child.href === pathname);
}

function accessLabel(type: AuthenticatedUserPresentation["tipoUsuario"]) {
  return type === "ADMIN" ? "Administrador" : "Usuário regular";
}

function accessInitials(type: AuthenticatedUserPresentation["tipoUsuario"]) {
  return type === "ADMIN" ? "AD" : "UR";
}

function ApplicationBrand() {
  return (
    <Link
      href="/"
      aria-label="CIFRA OS"
      className="inline-flex min-w-0 items-center gap-2.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
    >
      <CifraLogo
        alt=""
        className="h-8 w-auto shrink-0 object-contain"
        preload
      />
      <span
        aria-hidden="true"
        className="whitespace-nowrap text-sm font-bold tracking-tight text-foreground sm:text-base"
      >
        CIFRA OS
      </span>
    </Link>
  );
}

function SidebarToggleIcon({ expanded }: { expanded: boolean }) {
  return (
    <span className="relative size-5" aria-hidden="true">
      <IconLayoutSidebarLeftExpand
        size={20}
        stroke={1.8}
        className={`absolute inset-0 motion-safe:transition-[opacity,transform] duration-200 ease-out ${
          expanded ? "-rotate-12 opacity-0" : "rotate-0 opacity-100"
        }`}
      />
      <IconLayoutSidebarLeftCollapse
        size={20}
        stroke={1.8}
        className={`absolute inset-0 motion-safe:transition-[opacity,transform] duration-200 ease-out ${
          expanded ? "rotate-0 opacity-100" : "rotate-12 opacity-0"
        }`}
      />
    </span>
  );
}

function SubitemHoverLabel({ children }: { children: ReactNode }) {
  return (
    <span className="relative inline-flex after:absolute after:inset-x-0 after:-bottom-0.5 after:h-0.5 after:origin-left after:scale-x-0 after:rounded-full after:bg-accent-border after:transition-transform after:duration-200 after:ease-[cubic-bezier(0.22,1,0.36,1)] after:content-[''] group-hover/subitem:after:scale-x-100 group-focus-visible/subitem:after:scale-x-100 motion-reduce:after:transition-none">
      {children}
    </span>
  );
}

function ActiveRouteIndicator({ active }: { active: boolean }) {
  return (
    <span
      data-active-route-indicator={active || undefined}
      aria-hidden="true"
      className={`size-2 shrink-0 rounded-full ${active ? "bg-accent" : ""}`}
    />
  );
}

function CompactItemDetails({
  item,
  onNavigate,
  pathname,
  open,
  position,
  submenuId,
}: {
  item: NavigationItem;
  onNavigate?: () => void;
  pathname: string;
  open: boolean;
  position: Pick<CompactFlyoutState, "left" | "top"> | null;
  submenuId: string;
}) {
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    menuRef.current
      ?.querySelector<HTMLElement>('[role="menuitem"]:not([disabled])')
      ?.focus();
  }, [open]);

  if (!item.children) {
    return (
      <span
        role="tooltip"
        data-testid={`navigation-tooltip-${item.label.toLowerCase()}`}
        className="pointer-events-none invisible absolute left-full top-1/2 z-50 ml-3 -translate-y-1/2 whitespace-nowrap rounded-lg bg-inverse px-3 py-2 text-xs font-semibold text-inverse-foreground opacity-0 shadow-lg transition-[opacity,visibility] duration-150 group-hover/nav:visible group-hover/nav:opacity-100 group-focus-within/nav:visible group-focus-within/nav:opacity-100"
      >
        {item.label}
      </span>
    );
  }

  if (!open || !position || typeof document === "undefined") return null;

  return createPortal(
    <div
      ref={menuRef}
      id={submenuId}
      role="menu"
      aria-label={`Submenu de ${item.label}`}
      data-testid={`navigation-flyout-${item.label.toLowerCase()}`}
      data-compact-navigation-flyout="true"
      className="fixed z-50 w-56 rounded-2xl border border-border bg-surface p-2 shadow-xl shadow-slate-900/10"
      style={{ left: position.left, top: position.top }}
    >
      <div className="flex items-center justify-between gap-3 px-3 py-2">
        <p className="text-sm font-semibold text-foreground">{item.label}</p>
        {!item.children.some((child) => child.href) ? (
          <span className="text-[10px] font-semibold uppercase tracking-wide text-muted">
            Em breve
          </span>
        ) : null}
      </div>
      <div className="mt-1 grid gap-1 border-t border-border pt-1">
        {item.children.map((child) => {
          const childIsActive = child.href === pathname;

          return child.href ? (
            <Link
              key={child.label}
              href={child.href}
              role="menuitem"
              aria-current={childIsActive ? "page" : undefined}
              onClick={onNavigate}
              className={`group/subitem flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm font-semibold transition-colors hover:text-accent-foreground ${
                childIsActive
                  ? "bg-accent-soft text-foreground"
                  : "text-secondary"
              }`}
            >
              <ActiveRouteIndicator active={childIsActive} />
              <SubitemHoverLabel>{child.label}</SubitemHoverLabel>
            </Link>
          ) : (
            <button
              key={child.label}
              type="button"
              role="menuitem"
              disabled
              aria-label={`${child.label}, em breve`}
              className="flex min-h-10 w-full cursor-not-allowed items-center justify-between rounded-xl px-3 text-left text-sm text-muted"
            >
              {child.label}
              <span className="text-[10px] font-medium uppercase tracking-wide text-muted">
                Em breve
              </span>
            </button>
          );
        })}
      </div>
    </div>,
    document.body,
  );
}

function Navigation({
  onNavigate,
  compact = false,
  permissions = [],
  isAdmin = false,
  somentePortais = false,
}: {
  onNavigate?: () => void;
  compact?: boolean;
  permissions?: readonly string[];
  isAdmin?: boolean;
  somentePortais?: boolean;
}) {
  const pathname = usePathname() || "/";
  const navigationItems = navigationItemsForPermissions(
    permissions,
    isAdmin,
    somentePortais,
  );
  const firstModule = navigationItems.find((item) => !item.href);
  const submenuIdPrefix = useId();
  const compactButtonRefs = useRef(new Map<string, HTMLButtonElement>());
  const [compactFlyout, setCompactFlyout] = useState<CompactFlyoutState | null>(
    null,
  );
  const [expandedItems, setExpandedItems] = useState<Set<string>>(
    () =>
      new Set(
        navigationItems
          .filter((item) => hasActiveSubitem(item, pathname))
          .map((item) => item.label),
      ),
  );

  function toggleItem(label: string) {
    setExpandedItems((currentItems) => {
      const nextItems = new Set(currentItems);

      if (nextItems.has(label)) {
        nextItems.delete(label);
      } else {
        nextItems.add(label);
      }

      return nextItems;
    });
  }

  function toggleCompactItem(label: string) {
    setCompactFlyout((currentFlyout) => {
      if (currentFlyout?.label === label) return null;
      const button = compactButtonRefs.current.get(label);
      if (!button) return null;
      const rect = button.getBoundingClientRect();
      return { label, left: rect.right + 12, top: rect.top };
    });
  }

  const compactOpenLabel = compactFlyout?.label ?? null;

  useEffect(() => {
    if (!compact || !compactOpenLabel) return;

    const updatePosition = () => {
      const button = compactButtonRefs.current.get(compactOpenLabel);
      if (!button) return;
      const rect = button.getBoundingClientRect();
      setCompactFlyout((currentFlyout) => {
        if (currentFlyout?.label !== compactOpenLabel) return currentFlyout;
        const left = rect.right + 12;
        const top = rect.top;
        if (currentFlyout.left === left && currentFlyout.top === top) {
          return currentFlyout;
        }
        return { ...currentFlyout, left, top };
      });
    };
    const closeFromOutside = (event: Event) => {
      const target = event.target as Node;
      const trigger = compactButtonRefs.current.get(compactOpenLabel);
      const flyout = document.querySelector(
        '[data-compact-navigation-flyout="true"]',
      );
      if (trigger?.contains(target) || flyout?.contains(target)) return;
      setCompactFlyout(null);
    };
    const closeFromKeyboard = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setCompactFlyout(null);
      compactButtonRefs.current.get(compactOpenLabel)?.focus();
    };

    document.addEventListener("pointerdown", closeFromOutside, true);
    document.addEventListener("focusin", closeFromOutside);
    document.addEventListener("keydown", closeFromKeyboard);
    document.addEventListener("scroll", updatePosition, true);
    window.addEventListener("resize", updatePosition);
    return () => {
      document.removeEventListener("pointerdown", closeFromOutside, true);
      document.removeEventListener("focusin", closeFromOutside);
      document.removeEventListener("keydown", closeFromKeyboard);
      document.removeEventListener("scroll", updatePosition, true);
      window.removeEventListener("resize", updatePosition);
    };
  }, [compact, compactOpenLabel]);

  return (
    <nav aria-label="Navegação principal" className="mt-1">
      <p className="sidebar-heading h-6 overflow-hidden whitespace-nowrap px-3 text-xs font-semibold text-muted">
        Acesso direto
      </p>
      <ul className="grid grid-cols-1 gap-0.5">
        {navigationItems.map((item) => {
          const itemEmoji = (
            <span
              aria-hidden="true"
              className="inline-flex size-5 shrink-0 items-center justify-center text-xl leading-none"
            >
              {item.emoji}
            </span>
          );
          const itemIsActive = item.href
            ? item.href === "/"
              ? pathname === "/"
              : pathname === item.href || pathname.startsWith(`${item.href}/`)
            : hasActiveSubitem(item, pathname);
          const itemIsExpanded = compact
            ? compactFlyout?.label === item.label
            : expandedItems.has(item.label);
          const showSubmenu = !compact && itemIsExpanded;
          const showsCurrentPage =
            showSubmenu &&
            item.children?.some((child) => child.href === pathname);
          const submenuId = `${submenuIdPrefix}-${item.label
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")}`;

          return (
            <li key={item.label} className="group/nav relative">
              {item === firstModule ? (
                <div className="sidebar-heading h-12 overflow-hidden">
                  <p className="mx-3 mt-3 border-t border-border pt-3 text-xs font-semibold text-muted">
                    Módulos
                  </p>
                </div>
              ) : null}
              {item.href ? (
                <Link
                  href={item.href}
                  aria-current={
                    itemIsActive
                      ? pathname === item.href
                        ? "page"
                        : "location"
                      : undefined
                  }
                  onClick={onNavigate}
                  className={`sidebar-row flex min-h-10 items-center rounded-xl text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                    itemIsActive
                      ? "bg-accent-soft font-semibold text-accent-foreground"
                      : "font-medium text-secondary hover:bg-accent-soft hover:text-accent-foreground"
                  } ${compact ? "pl-[1.375rem]" : "pl-3"}`}
                >
                  {itemEmoji}
                  <span className="sidebar-label ml-3 min-w-0 flex-1 overflow-hidden whitespace-nowrap">
                    {item.label}
                  </span>
                </Link>
              ) : (
                <button
                  ref={(button) => {
                    if (button) {
                      compactButtonRefs.current.set(item.label, button);
                    } else {
                      compactButtonRefs.current.delete(item.label);
                    }
                  }}
                  type="button"
                  aria-label={
                    compact && !item.children?.some((child) => child.href)
                      ? `${item.label}, em breve`
                      : item.label
                  }
                  aria-expanded={itemIsExpanded}
                  aria-controls={submenuId}
                  aria-haspopup={compact ? "menu" : undefined}
                  onClick={
                    compact
                      ? () => toggleCompactItem(item.label)
                      : () => toggleItem(item.label)
                  }
                  className={`sidebar-row relative flex min-h-10 w-full cursor-pointer items-center rounded-xl text-left text-sm transition-colors hover:bg-accent-soft hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                    itemIsActive && !showsCurrentPage
                      ? "bg-accent-soft font-semibold text-accent-foreground"
                      : itemIsExpanded
                        ? "bg-surface-muted font-semibold text-foreground"
                        : "font-medium text-secondary"
                  } ${compact ? "pl-[1.375rem]" : "pl-3"}`}
                >
                  {itemEmoji}
                  <span className="sidebar-label ml-3 min-w-0 flex-1 overflow-hidden whitespace-nowrap">
                    {item.label}
                  </span>
                  <IconChevronRight
                    data-testid={`navigation-disclosure-${item.label.toLowerCase()}`}
                    aria-hidden="true"
                    size={16}
                    stroke={2}
                    className={`absolute motion-safe:transition-[right,transform] motion-safe:duration-300 motion-safe:ease-in-out ${
                      compact ? "right-0 scale-75 text-muted" : "right-3"
                    } ${!compact && itemIsExpanded ? "rotate-90" : "rotate-0"}`}
                  />
                </button>
              )}
              {item.children ? (
                <div
                  id={compact ? undefined : submenuId}
                  inert={!showSubmenu}
                  aria-hidden={!showSubmenu}
                  className={`grid grid-cols-1 motion-safe:transition-[grid-template-rows,opacity] motion-safe:duration-300 motion-safe:ease-in-out ${
                    showSubmenu
                      ? "grid-rows-[1fr] opacity-100"
                      : "grid-rows-[0fr] opacity-0"
                  }`}
                >
                  <div className="min-h-0 overflow-clip">
                    <ul
                      data-testid={`navigation-submenu-${item.label.toLowerCase()}`}
                      className="sidebar-tree ml-11 mt-1 grid gap-0.5 lg:min-w-52"
                    >
                      {item.children.map((child) => (
                        <li key={child.label} className="relative">
                          {child.href ? (
                            <Link
                              href={child.href}
                              aria-current={
                                pathname === child.href ? "page" : undefined
                              }
                              onClick={onNavigate}
                              className={`group/subitem flex min-h-9 items-center gap-3 rounded-lg px-3 text-sm transition-colors hover:text-accent-foreground ${
                                pathname === child.href
                                  ? "bg-accent-soft font-semibold text-accent-foreground"
                                  : "text-secondary"
                              }`}
                            >
                              {pathname === child.href ? (
                                <span
                                  data-active-route-indicator
                                  aria-hidden="true"
                                  className="absolute top-1/2 -left-[1.625rem] z-10 size-2 -translate-y-1/2 rounded-full bg-accent"
                                />
                              ) : null}
                              <SubitemHoverLabel>
                                {child.label}
                              </SubitemHoverLabel>
                            </Link>
                          ) : (
                            <span className="flex min-h-9 cursor-not-allowed items-center justify-between rounded-lg px-3 text-sm text-muted">
                              {child.label}
                              <span className="text-[9px] font-semibold uppercase tracking-wide">
                                Em breve
                              </span>
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              ) : null}
              {compact ? (
                <CompactItemDetails
                  item={item}
                  onNavigate={() => {
                    setCompactFlyout(null);
                    onNavigate?.();
                  }}
                  pathname={pathname}
                  open={compactFlyout?.label === item.label}
                  position={
                    compactFlyout?.label === item.label ? compactFlyout : null
                  }
                  submenuId={submenuId}
                />
              ) : null}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function ProfileEmoji({ children }: { children: string }) {
  return (
    <span
      aria-hidden="true"
      className="inline-flex size-[18px] shrink-0 items-center justify-center text-lg leading-none"
    >
      {children}
    </span>
  );
}

function CurrentUser({
  user,
  logoutAction,
  onEditProfile,
  compact = false,
}: {
  user: AuthenticatedUserPresentation;
  logoutAction: () => Promise<void>;
  onEditProfile?: () => void;
  compact?: boolean;
}) {
  const { theme, setTheme } = useTheme();
  const pendingTheme = useRef<"light" | "dark" | null>(null);
  const profileTrigger = useRef<HTMLButtonElement>(null);
  const typeLabel = accessLabel(user.tipoUsuario);
  const displayName = user.nome?.trim() || typeLabel;

  return (
    <div className="border-t border-border pt-3">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={`Perfil: ${displayName}`}
            ref={profileTrigger}
            className={`sidebar-row relative flex min-h-11 w-full min-w-0 cursor-pointer overflow-hidden items-center rounded-xl text-left transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
              compact ? "pl-3" : "pl-2"
            }`}
          >
            <UsuarioAvatar
              fotoId={user.fotoId}
              nome={user.nome}
              fallback={accessInitials(user.tipoUsuario)}
              size="md"
            />
            <span className="sidebar-label ml-3 min-w-0 flex-1 pr-8">
              <span className="block truncate text-sm font-semibold text-foreground">
                {displayName}
              </span>
              <span className="block truncate text-xs text-muted">
                {user.identificacao}
              </span>
            </span>
            <IconSelector
              data-profile-menu-disclosure
              aria-hidden="true"
              size={18}
              stroke={1.8}
              className="sidebar-label absolute right-2 text-muted"
            />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align={compact ? "center" : "start"}
          side="top"
          onCloseAutoFocus={(event) => {
            if (!pendingTheme.current) return;
            event.preventDefault();
            profileTrigger.current?.focus();
            const nextTheme = pendingTheme.current;
            pendingTheme.current = null;
            setTheme(nextTheme);
          }}
        >
          <DropdownMenuLabel>
            <span className="block truncate">{displayName}</span>
            <span className="block truncate text-xs font-normal text-muted">
              {user.identificacao}
            </span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {onEditProfile ? (
            <>
              <DropdownMenuItem
                onSelect={() => {
                  onEditProfile();
                }}
                className="gap-2"
              >
                <ProfileEmoji>✏️</ProfileEmoji>
                Editar perfil
              </DropdownMenuItem>
              <DropdownMenuSeparator />
            </>
          ) : null}
          <DropdownMenuLabel className="pb-1 text-xs font-medium text-muted">
            Tema
          </DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={theme}
            onValueChange={(value) => {
              pendingTheme.current = value === "dark" ? "dark" : "light";
            }}
          >
            <DropdownMenuRadioItem value="light" className="gap-2">
              <ProfileEmoji>☀️</ProfileEmoji>
              Claro
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="dark" className="gap-2">
              <ProfileEmoji>🌙</ProfileEmoji>
              Escuro
            </DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
          <form action={logoutAction}>
            <DropdownMenuItem
              asChild
              onSelect={(event) => {
                // Preserve the form until the browser dispatches its submit event.
                event.preventDefault();
              }}
            >
              <button type="submit" className="w-full gap-2 text-left">
                <ProfileEmoji>🚪</ProfileEmoji>
                Sair
              </button>
            </DropdownMenuItem>
          </form>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

function SidebarContent({
  user,
  permissions,
  logoutAction,
  onEditProfile,
  onNavigate,
  onClose,
  compact = false,
}: {
  user: AuthenticatedUserPresentation;
  permissions: readonly string[];
  logoutAction: () => Promise<void>;
  onEditProfile?: () => void;
  onNavigate?: () => void;
  onClose?: () => void;
  compact?: boolean;
}) {
  return (
    <div
      data-compact={compact || undefined}
      className="flex h-full min-h-0 flex-col overflow-hidden px-4 pt-3"
    >
      {onClose ? (
        <div className="flex min-h-10 items-center justify-end">
          <button
            type="button"
            aria-label="Fechar menu"
            onClick={onClose}
            className="grid size-10 cursor-pointer place-items-center rounded-xl text-muted transition-colors hover:bg-surface-strong hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            <IconX aria-hidden="true" size={21} stroke={1.8} />
          </button>
        </div>
      ) : null}
      <div
        data-testid="sidebar-navigation-scroll"
        className="-mx-4 min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-6 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
      >
        <Navigation
          isAdmin={user.tipoUsuario === "ADMIN"}
          somentePortais={user.somentePortais}
          onNavigate={onNavigate}
          compact={compact}
          permissions={permissions}
        />
      </div>
      <div
        data-testid="sidebar-fixed-footer"
        className="relative z-30 shrink-0 bg-surface py-3"
      >
        <CurrentUser
          user={user}
          logoutAction={logoutAction}
          onEditProfile={onEditProfile}
          compact={compact}
        />
      </div>
    </div>
  );
}

function ApplicationBar({
  paginasBusca,
  isSidebarExpanded,
  onOpenMenu,
  onToggleSidebar,
}: {
  paginasBusca: ResultadoBusca[];
  isSidebarExpanded: boolean;
  onOpenMenu: () => void;
  onToggleSidebar: () => void;
}) {
  return (
    <header
      data-testid="application-bar"
      className="relative z-50 flex h-12 shrink-0 items-center gap-3 border-b border-border bg-surface px-0 text-foreground shadow-[0_1px_0_rgba(15,23,42,0.02)]"
    >
      <div
        data-testid="application-bar-navigation"
        className="flex h-full shrink-0 items-center gap-2 pl-3 sm:gap-3 sm:pl-4 lg:pl-7"
      >
        <button
          type="button"
          aria-label="Abrir menu"
          onClick={onOpenMenu}
          className="grid size-9 cursor-pointer place-items-center rounded-lg text-secondary transition-colors hover:bg-accent-soft hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus active:bg-accent-soft lg:hidden"
        >
          <IconMenu2 aria-hidden="true" size={21} stroke={1.8} />
        </button>
        <button
          type="button"
          aria-label={
            isSidebarExpanded ? "Recolher sidebar" : "Expandir sidebar"
          }
          aria-expanded={isSidebarExpanded}
          onClick={onToggleSidebar}
          className="hidden size-9 cursor-pointer place-items-center rounded-lg text-secondary transition-colors hover:bg-accent-soft hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus active:bg-accent-soft lg:grid"
        >
          <SidebarToggleIcon expanded={isSidebarExpanded} />
        </button>

        <ApplicationBrand />
      </div>

      <div
        data-testid="application-bar-actions"
        className="ml-auto flex min-w-0 flex-1 items-center justify-end pr-3 sm:pr-4"
      >
        <div className="flex w-full max-w-lg items-center justify-end gap-2 sm:gap-3">
          <BuscaGlobal paginas={paginasBusca} />
          <NotificacaoBell />
        </div>
      </div>
    </header>
  );
}

export function AuthenticatedLayout({
  children,
  user,
  permissions = [],
  logoutAction = defaultLogoutAction,
  incorporatedEmail,
}: AuthenticatedLayoutProps) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isSidebarExpanded, setIsSidebarExpanded] = useState(true);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const canEditProfile = user.tipoUsuario === "REGULAR";
  const handleEditProfile = canEditProfile
    ? () => {
        setIsMenuOpen(false);
        setIsProfileOpen(true);
      }
    : undefined;
  const paginasBusca = navigationItemsForPermissions(
    permissions,
    user.tipoUsuario === "ADMIN",
    user.somentePortais ?? false,
  ).flatMap(({ label, href, children }) => {
    if (href) return [{ titulo: label, href }];
    return (children ?? []).flatMap((item) =>
      item.href
        ? [{ titulo: item.label, contexto: label, href: item.href }]
        : [],
    );
  });

  return (
    <QueryProvider>
      <PresencaProvider disabled={Boolean(incorporatedEmail)}>
        <div className="flex h-[100dvh] flex-col overflow-hidden bg-background text-foreground">
        {incorporatedEmail ? (
          <IncorporacaoBanner email={incorporatedEmail} />
        ) : null}
        <ApplicationBar
          paginasBusca={paginasBusca}
          isSidebarExpanded={isSidebarExpanded}
          onOpenMenu={() => setIsMenuOpen(true)}
          onToggleSidebar={() =>
            setIsSidebarExpanded((isExpanded) => !isExpanded)
          }
        />

        <Drawer
          open={isMenuOpen}
          onOpenChange={setIsMenuOpen}
          side="left"
          title="Navegação principal"
        >
          <SidebarContent
            user={user}
            permissions={permissions}
            logoutAction={logoutAction}
            onEditProfile={handleEditProfile}
            onNavigate={() => setIsMenuOpen(false)}
            onClose={() => setIsMenuOpen(false)}
          />
        </Drawer>

        <div className="flex min-h-0 flex-1">
          <aside
            data-testid="desktop-sidebar"
            className={`sidebar-shell relative z-40 hidden h-full shrink-0 border-r border-border bg-surface lg:block ${
              isSidebarExpanded ? "w-72" : "w-24"
            }`}
          >
            <SidebarContent
              user={user}
              permissions={permissions}
              logoutAction={logoutAction}
              onEditProfile={handleEditProfile}
              compact={!isSidebarExpanded}
            />
          </aside>

          <div
            data-testid="authenticated-content-scroll"
            className="relative min-w-0 flex-1 overflow-y-auto"
          >
            <main className="min-w-0 overflow-x-hidden">{children}</main>
          </div>
        </div>
      </div>
      {canEditProfile ? (
        <EditarPerfilDialog
          open={isProfileOpen}
          onOpenChange={setIsProfileOpen}
        />
      ) : null}
      </PresencaProvider>
    </QueryProvider>
  );
}
