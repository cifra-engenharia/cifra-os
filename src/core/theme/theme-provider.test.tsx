import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  THEME_STORAGE_KEY,
  ThemeProvider,
  ThemeToggle,
  useTheme,
} from "@/core/theme/theme-provider";
import { THEME_INITIALIZATION_SCRIPT } from "@/core/theme/theme";

function ThemeChoices() {
  const { setTheme } = useTheme();
  return <button onClick={() => setTheme("light")}>Claro</button>;
}

describe("ThemeProvider", () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.classList.remove("dark");
    document.documentElement.style.colorScheme = "";
    vi.stubGlobal("matchMedia", vi.fn().mockReturnValue({ matches: true }));
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("inicia no modo claro sem seguir o tema escuro do sistema", () => {
    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    );

    expect(document.documentElement).not.toHaveClass("dark");
    expect(document.documentElement.style.colorScheme).toBe("light");
    expect(
      screen.getByRole("button", { name: "Ativar modo escuro" }),
    ).toBeVisible();
  });

  it("não inicia uma transição ao selecionar o tema atual", () => {
    const start = vi.fn();
    Object.defineProperty(document, "startViewTransition", {
      configurable: true,
      value: start,
    });
    vi.stubGlobal("matchMedia", vi.fn().mockReturnValue({ matches: false }));
    try {
      render(
        <ThemeProvider>
          <ThemeChoices />
        </ThemeProvider>,
      );
      fireEvent.click(screen.getByRole("button", { name: "Claro" }));
      expect(start).not.toHaveBeenCalled();
    } finally {
      delete (document as Partial<Document>).startViewTransition;
    }
  });

  it("troca para o modo escuro e persiste a escolha", () => {
    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Ativar modo escuro" }));

    expect(document.documentElement).toHaveClass("dark");
    expect(document.documentElement.style.colorScheme).toBe("dark");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");
    expect(
      screen.getByRole("button", { name: "Ativar modo claro" }),
    ).toBeVisible();
  });

  it("restaura a preferência persistida ao carregar", () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, "dark");

    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    );

    expect(document.documentElement).toHaveClass("dark");
    expect(document.documentElement.style.colorScheme).toBe("dark");
  });

  it("aplica a preferência persistida antes da hidratação", () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, "dark");

    window.eval(THEME_INITIALIZATION_SCRIPT);

    expect(document.documentElement).toHaveClass("dark");
    expect(document.documentElement.style.colorScheme).toBe("dark");
  });

  it("sincroniza mudanças de preferência feitas em outra aba", () => {
    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    );

    act(() => {
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: THEME_STORAGE_KEY,
          newValue: "dark",
        }),
      );
    });

    expect(document.documentElement).toHaveClass("dark");
    expect(
      screen.getByRole("button", { name: "Ativar modo claro" }),
    ).toBeVisible();
  });
});
