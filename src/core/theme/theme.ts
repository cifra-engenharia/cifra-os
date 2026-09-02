export const THEME_STORAGE_KEY = "cifra-os-theme";

export type Theme = "light" | "dark";

export const THEME_INITIALIZATION_SCRIPT = `(() => {
  try {
    const theme = localStorage.getItem("${THEME_STORAGE_KEY}") === "dark" ? "dark" : "light";
    document.documentElement.classList.toggle("dark", theme === "dark");
    document.documentElement.style.colorScheme = theme;
  } catch {
    document.documentElement.classList.remove("dark");
    document.documentElement.style.colorScheme = "light";
  }
})();`;

export function isTheme(value: string | null): value is Theme {
  return value === "light" || value === "dark";
}
