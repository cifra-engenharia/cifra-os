"use client";

import { useState, type ReactNode } from "react";

import {
  IconBell,
  IconChevronRight,
  IconFileDescription,
  IconLayoutDashboard,
  IconLayoutSidebarLeftCollapse,
  IconLayoutSidebarLeftExpand,
  IconLogout,
  IconMenu2,
  IconSearch,
  IconShieldLock,
  IconUsersGroup,
  IconX,
  type Icon,
} from "@tabler/icons-react";
import Link from "next/link";

import { Drawer } from "@/components/godui/drawer";
import { logoutAction as defaultLogoutAction } from "@/modules/auth/login/actions/login.actions";

export type AuthenticatedUserPresentation = {
  identificacao: string;
  tipoUsuario: "ADMIN" | "REGULAR";
};

type AuthenticatedLayoutProps = {
  children: ReactNode;
  user: AuthenticatedUserPresentation;
  logoutAction?: () => Promise<void>;
};

type NavigationItem = {
  label: string;
  icon: Icon;
  active?: boolean;
  href?: string;
  children?: string[];
};

const navigationItems: NavigationItem[] = [
  {
    label: "Dashboard",
    icon: IconLayoutDashboard,
    active: true,
    href: "/",
  },
  {
    label: "Licitações",
    icon: IconFileDescription,
    children: ["Contratos", "Clientes"],
  },
  {
    label: "RH/DP",
    icon: IconUsersGroup,
    children: ["Funcionários", "Cargos"],
  },
  {
    label: "Administração",
    icon: IconShieldLock,
    children: ["Usuários", "Perfis", "Permissões"],
  },
];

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
      className="inline-flex min-w-0 items-center gap-2.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
    >
      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[#19191a] text-xs font-bold tracking-tight text-white">
        CO
      </span>
      <span
        aria-hidden="true"
        className="whitespace-nowrap text-sm font-bold tracking-tight text-[#19191a] sm:text-base"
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
        className={`absolute inset-0 transition-[opacity,transform] duration-200 ease-out ${
          expanded ? "-rotate-12 opacity-0" : "rotate-0 opacity-100"
        }`}
      />
      <IconLayoutSidebarLeftCollapse
        size={20}
        stroke={1.8}
        className={`absolute inset-0 transition-[opacity,transform] duration-200 ease-out ${
          expanded ? "rotate-0 opacity-100" : "rotate-12 opacity-0"
        }`}
      />
    </span>
  );
}

function CompactItemDetails({ item }: { item: NavigationItem }) {
  if (!item.children) {
    return (
      <span
        role="tooltip"
        data-testid={`navigation-tooltip-${item.label.toLowerCase()}`}
        className="pointer-events-none invisible absolute left-full top-1/2 z-50 ml-3 -translate-y-1/2 whitespace-nowrap rounded-lg bg-[#19191a] px-3 py-2 text-xs font-semibold text-white opacity-0 shadow-lg transition-[opacity,visibility] duration-150 group-hover/nav:visible group-hover/nav:opacity-100 group-focus-within/nav:visible group-focus-within/nav:opacity-100"
      >
        {item.label}
      </span>
    );
  }

  return (
    <div
      role="menu"
      aria-label={`Submenu de ${item.label}`}
      data-testid={`navigation-flyout-${item.label.toLowerCase()}`}
      className="invisible absolute left-full top-0 z-50 pl-3 opacity-0 transition-[opacity,visibility] duration-150 group-hover/nav:visible group-hover/nav:opacity-100 group-focus-within/nav:visible group-focus-within/nav:opacity-100"
    >
      <div className="w-56 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl shadow-slate-900/10">
        <div className="flex items-center justify-between gap-3 px-3 py-2">
          <p className="text-sm font-semibold text-[#19191a]">{item.label}</p>
          <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
            Em breve
          </span>
        </div>
        <div className="mt-1 grid gap-1 border-t border-slate-100 pt-1">
          {item.children.map((child) => (
            <button
              key={child}
              type="button"
              role="menuitem"
              disabled
              aria-label={`${child}, em breve`}
              className="flex min-h-10 w-full cursor-not-allowed items-center justify-between rounded-xl px-3 text-left text-sm text-slate-500"
            >
              {child}
              <span className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
                Em breve
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function Navigation({
  onNavigate,
  compact = false,
}: {
  onNavigate?: () => void;
  compact?: boolean;
}) {
  return (
    <nav aria-label="Navegação principal" className="mt-1">
      <p
        className={`text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400 ${
          compact ? "sr-only" : "px-3"
        }`}
      >
        Módulos
      </p>
      <ul className={`${compact ? "mt-0" : "mt-3"} grid gap-1.5`}>
        {navigationItems.map((item) => {
          const ItemIcon = item.icon;

          return (
            <li key={item.label} className="group/nav relative">
              {item.href ? (
                <Link
                  href={item.href}
                  aria-current={item.active ? "page" : undefined}
                  onClick={onNavigate}
                  className={`flex min-h-11 items-center rounded-xl bg-emerald-50 text-sm font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                    compact ? "justify-center px-0" : "gap-3 px-3"
                  }`}
                >
                  <ItemIcon aria-hidden="true" size={20} stroke={1.8} />
                  <span className={compact ? "sr-only" : "flex-1"}>
                    {item.label}
                  </span>
                </Link>
              ) : (
                <button
                  type="button"
                  aria-disabled="true"
                  aria-label={`${item.label}, em breve`}
                  className={`flex min-h-11 w-full cursor-not-allowed items-center rounded-xl text-left text-sm font-medium text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                    compact ? "justify-center px-0" : "gap-3 px-3"
                  }`}
                >
                  <ItemIcon aria-hidden="true" size={20} stroke={1.8} />
                  <span className={compact ? "sr-only" : "flex-1"}>
                    {item.label}
                  </span>
                  {compact ? (
                    <IconChevronRight
                      aria-hidden="true"
                      size={13}
                      stroke={2}
                      className="absolute right-1.5 text-slate-300"
                    />
                  ) : (
                    <span className="rounded-md bg-slate-100 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                      Em breve
                    </span>
                  )}
                </button>
              )}
              {compact ? <CompactItemDetails item={item} /> : null}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function CurrentUser({
  user,
  logoutAction,
  compact = false,
}: {
  user: AuthenticatedUserPresentation;
  logoutAction: () => Promise<void>;
  compact?: boolean;
}) {
  return (
    <div className="border-t border-slate-200 pt-5">
      <div
        className={`flex min-w-0 items-center ${compact ? "justify-center" : "gap-3"}`}
      >
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-emerald-100 text-xs font-bold text-emerald-800">
          {accessInitials(user.tipoUsuario)}
        </span>
        <div className={compact ? "sr-only" : "min-w-0 flex-1"}>
          <p className="truncate text-sm font-semibold text-[#19191a]">
            {accessLabel(user.tipoUsuario)}
          </p>
          <p className="truncate text-xs text-slate-500">
            {user.identificacao}
          </p>
        </div>
      </div>
      <form action={logoutAction} className="mt-4">
        <button
          type="submit"
          aria-label={compact ? "Sair" : undefined}
          title={compact ? "Sair" : undefined}
          className={`inline-flex min-h-10 w-full cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 hover:text-[#19191a] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 active:translate-y-px ${
            compact ? "px-0" : "gap-2 px-3"
          }`}
        >
          <IconLogout aria-hidden="true" size={18} stroke={1.8} />
          <span className={compact ? "sr-only" : undefined}>Sair</span>
        </button>
      </form>
    </div>
  );
}

function SidebarContent({
  user,
  logoutAction,
  onNavigate,
  onClose,
  compact = false,
}: {
  user: AuthenticatedUserPresentation;
  logoutAction: () => Promise<void>;
  onNavigate?: () => void;
  onClose?: () => void;
  compact?: boolean;
}) {
  return (
    <div
      className={`flex h-full flex-col py-5 transition-[padding] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] sm:py-6 ${
        compact ? "px-3" : "px-5 sm:px-6"
      }`}
    >
      {onClose ? (
        <div className="flex min-h-10 items-center justify-end">
          <button
            type="button"
            aria-label="Fechar menu"
            onClick={onClose}
            className="grid size-10 cursor-pointer place-items-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-[#19191a] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
          >
            <IconX aria-hidden="true" size={21} stroke={1.8} />
          </button>
        </div>
      ) : null}
      <Navigation onNavigate={onNavigate} compact={compact} />
      <div className="mt-auto pt-8">
        <CurrentUser
          user={user}
          logoutAction={logoutAction}
          compact={compact}
        />
      </div>
    </div>
  );
}

function ApplicationBar({
  isSidebarExpanded,
  onOpenMenu,
  onToggleSidebar,
}: {
  isSidebarExpanded: boolean;
  onOpenMenu: () => void;
  onToggleSidebar: () => void;
}) {
  return (
    <div
      data-testid="application-bar"
      className="relative z-50 grid h-12 shrink-0 grid-cols-[1fr_auto_1fr] items-center border-b border-slate-200 bg-white px-3 text-[#19191a] shadow-[0_1px_0_rgba(15,23,42,0.02)] sm:px-4"
    >
      <div className="justify-self-start">
        <button
          type="button"
          aria-label="Abrir menu"
          onClick={onOpenMenu}
          className="grid size-9 cursor-pointer place-items-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-[#19191a] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 lg:hidden"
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
          className="hidden size-9 cursor-pointer place-items-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-[#19191a] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 lg:grid"
        >
          <SidebarToggleIcon expanded={isSidebarExpanded} />
        </button>
      </div>

      <div className="justify-self-center">
        <ApplicationBrand />
      </div>

      <div aria-hidden="true" />
    </div>
  );
}

function Topbar({ user }: { user: AuthenticatedUserPresentation }) {
  return (
    <header className="shrink-0 border-b border-slate-200 bg-[#f4f5f7] px-4 text-[#19191a] sm:px-6 lg:px-8">
      <div className="flex min-h-16 items-center gap-3 sm:gap-5">
        <h1 className="min-w-0 flex-1 truncate text-lg font-semibold tracking-tight sm:text-xl">
          Dashboard
        </h1>

        <div className="hidden w-full max-w-sm sm:block">
          <label className="relative block">
            <span className="sr-only">Busca em breve</span>
            <IconSearch
              aria-hidden="true"
              size={18}
              stroke={1.8}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="search"
              disabled
              placeholder="Buscar no sistema"
              className="h-10 w-full cursor-not-allowed rounded-xl border border-slate-200 bg-white pl-10 pr-4 text-sm text-slate-700 shadow-sm outline-none placeholder:text-slate-400 disabled:opacity-100"
            />
          </label>
        </div>

        <button
          type="button"
          disabled
          aria-label="Notificações, em breve"
          className="grid size-10 shrink-0 cursor-not-allowed place-items-center rounded-xl border border-slate-200 bg-white text-slate-500 shadow-sm"
        >
          <IconBell aria-hidden="true" size={20} stroke={1.8} />
        </button>

        <span
          aria-label={`Perfil: ${accessLabel(user.tipoUsuario)}`}
          title="Perfil do usuário"
          className="grid size-10 shrink-0 place-items-center rounded-xl border border-emerald-200 bg-emerald-100 text-xs font-bold text-emerald-800 shadow-sm"
        >
          {accessInitials(user.tipoUsuario)}
        </span>
      </div>

      <div className="pb-3 sm:hidden">
        <label className="relative block">
          <span className="sr-only">Busca em breve</span>
          <IconSearch
            aria-hidden="true"
            size={18}
            stroke={1.8}
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            type="search"
            disabled
            placeholder="Buscar no sistema"
            className="h-10 w-full cursor-not-allowed rounded-xl border border-slate-200 bg-white pl-10 pr-4 text-sm text-slate-700 shadow-sm outline-none placeholder:text-slate-400 disabled:opacity-100"
          />
        </label>
      </div>
    </header>
  );
}

export function AuthenticatedLayout({
  children,
  user,
  logoutAction = defaultLogoutAction,
}: AuthenticatedLayoutProps) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isSidebarExpanded, setIsSidebarExpanded] = useState(true);

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-[#f4f5f7] text-[#19191a]">
      <ApplicationBar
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
          logoutAction={logoutAction}
          onNavigate={() => setIsMenuOpen(false)}
          onClose={() => setIsMenuOpen(false)}
        />
      </Drawer>

      <div className="flex min-h-0 flex-1">
        <aside
          data-testid="desktop-sidebar"
          className={`relative z-40 hidden h-full shrink-0 border-r border-slate-200 bg-white transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] lg:block ${
            isSidebarExpanded ? "w-72" : "w-24"
          }`}
        >
          <SidebarContent
            user={user}
            logoutAction={logoutAction}
            compact={!isSidebarExpanded}
          />
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <Topbar user={user} />
          <main className="min-w-0 flex-1 overflow-x-hidden overflow-y-auto">
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
