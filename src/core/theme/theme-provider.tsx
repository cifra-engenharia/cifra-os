"use client";

import { IconMoon, IconSun } from "@tabler/icons-react";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useSyncExternalStore,
} from "react";
import { flushSync } from "react-dom";

import { isTheme, type Theme, THEME_STORAGE_KEY } from "@/core/theme/theme";
import {
  cancelThemeTransition,
  transitionTheme,
} from "@/core/theme/theme-transition";

export { THEME_STORAGE_KEY } from "@/core/theme/theme";

type ThemeContextValue = {
  theme: Theme;
  setTheme(theme: Theme): void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);
const themeListeners = new Set<() => void>();

function applyTheme(theme: Theme) {
  document.documentElement.classList.toggle("dark", theme === "dark");
  document.documentElement.style.colorScheme = theme;
}

function readStoredTheme(): Theme {
  try {
    const storedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
    return isTheme(storedTheme) ? storedTheme : "light";
  } catch {
    return "light";
  }
}

function getBrowserTheme(): Theme {
  if (document.documentElement.classList.contains("dark")) return "dark";
  return readStoredTheme();
}

function emitThemeChange() {
  themeListeners.forEach((listener) => listener());
}

function syncStoredTheme(event: StorageEvent) {
  if (event.key !== THEME_STORAGE_KEY) return;
  cancelThemeTransition();
  applyTheme(isTheme(event.newValue) ? event.newValue : "light");
  emitThemeChange();
}

function subscribeToTheme(listener: () => void) {
  themeListeners.add(listener);

  if (themeListeners.size === 1) {
    window.addEventListener("storage", syncStoredTheme);
  }

  return () => {
    themeListeners.delete(listener);
    if (themeListeners.size === 0) {
      window.removeEventListener("storage", syncStoredTheme);
    }
  };
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const theme = useSyncExternalStore(
    subscribeToTheme,
    getBrowserTheme,
    (): Theme => "light",
  );

  const setTheme = useCallback((nextTheme: Theme) => {
    // Cancel even when returning to the current theme before capture has run.
    if (nextTheme === getBrowserTheme()) {
      cancelThemeTransition();
      return;
    }
    transitionTheme(() => {
      applyTheme(nextTheme);

      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
      } catch {
        // O tema continua aplicado durante a sessão quando o storage não está disponível.
      }

      flushSync(emitThemeChange);
    });
  }, []);

  useLayoutEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const value = useMemo(() => ({ theme, setTheme }), [setTheme, theme]);

  return <ThemeContext value={value}>{children}</ThemeContext>;
}

export function useTheme() {
  const context = useContext(ThemeContext);

  if (!context) {
    throw new Error("useTheme deve ser utilizado dentro de ThemeProvider.");
  }

  return context;
}

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const isDark = theme === "dark";
  const nextTheme = isDark ? "light" : "dark";
  const label = isDark ? "Ativar modo claro" : "Ativar modo escuro";

  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={() => setTheme(nextTheme)}
      className="fixed right-3 top-1.5 z-[60] inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-border bg-surface px-2.5 text-sm font-semibold text-secondary shadow-sm transition-colors hover:bg-surface-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:right-4"
    >
      {isDark ? (
        <IconSun aria-hidden="true" size={18} stroke={1.8} />
      ) : (
        <IconMoon aria-hidden="true" size={18} stroke={1.8} />
      )}
      <span className="hidden sm:inline">{isDark ? "Claro" : "Escuro"}</span>
    </button>
  );
}
