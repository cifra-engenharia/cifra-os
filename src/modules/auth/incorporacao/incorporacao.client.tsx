"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { IconArrowLeft, IconLoader2 } from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import { CONTEXTO_ACESSO } from "./incorporacao";
import {
  accessContextSyncKey,
  announceAccessContextChange,
  refreshAccessContext,
} from "./fetch-with-access-context";

const RevisionContext = createContext<string | null>(null);
type NavigationStatus = "confirmed" | "checking" | "error";
const NavigationContext = createContext<NavigationStatus>("confirmed");

export function AccessContextContent({ children }: { children: ReactNode }) {
  const status = useContext(NavigationContext);
  if (status === "confirmed") return children;
  if (status === "error") {
    return (
      <div className="p-4 text-sm">
        <p role="alert">Não foi possível conferir a conta em uso.</p>
        <Button
          variant="outline"
          className="mt-2"
          onClick={() => window.location.reload()}
        >
          Atualizar a página
        </Button>
      </div>
    );
  }
  return (
    <div
      role="status"
      className="pointer-events-none absolute inset-0 grid place-items-center text-muted"
    >
      <IconLoader2
        aria-hidden="true"
        size={24}
        className="motion-safe:animate-spin"
      />
      <span className="sr-only">Conferindo a conta em uso…</span>
    </div>
  );
}

export function useAccessContext() {
  return useContext(RevisionContext);
}

export function AccessContextField() {
  const revision = useAccessContext();
  return revision ? (
    <input type="hidden" name={CONTEXTO_ACESSO} value={revision} />
  ) : null;
}

export function AccessContextProvider({
  revision,
  children,
}: {
  revision: string | null;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const route = `${pathname}?${searchParams}`;
  const [navigation, setNavigation] = useState<{
    route: string;
    status: NavigationStatus;
  }>({
    route,
    status: "confirmed",
  });
  if (navigation.route !== route) setNavigation({ route, status: "checking" });

  useEffect(() => {
    let disposed = false;
    function settleRoute(status: NavigationStatus) {
      setNavigation((current) =>
        current.route === route && current.status !== "confirmed"
          ? { route, status }
          : current,
      );
    }

    async function verify() {
      try {
        const response = await fetch("/api/incorporacao", {
          cache: "no-store",
        });
        if (disposed) return;
        if (response.status === 401) {
          refreshAccessContext();
          return;
        }
        if (response.ok) {
          const current = (await response.json()) as {
            revision: string | null;
          };
          if (disposed) return;
          if (current.revision !== revision) {
            refreshAccessContext();
            return;
          }
          settleRoute("confirmed");
          return;
        }
      } catch {
        // Leave the new page hidden when the current account could not be confirmed.
      }
      if (!disposed) settleRoute("error");
    }

    const synchronize = (event: StorageEvent) => {
      if (event.key === accessContextSyncKey && event.newValue !== revision)
        void verify();
    };
    const checkVisible = () => {
      if (document.visibilityState === "visible") void verify();
    };
    const checkRestoredPage = (event: PageTransitionEvent) => {
      if (event.persisted) void verify();
    };
    if (navigation.status === "checking") void verify();
    window.addEventListener("storage", synchronize);
    window.addEventListener("pageshow", checkRestoredPage);
    document.addEventListener("visibilitychange", checkVisible);
    return () => {
      disposed = true;
      window.removeEventListener("storage", synchronize);
      window.removeEventListener("pageshow", checkRestoredPage);
      document.removeEventListener("visibilitychange", checkVisible);
    };
  }, [revision, route, navigation.status]);
  return (
    <RevisionContext.Provider value={revision}>
      <div
        id="cifra-contexto-acesso"
        data-revision={revision ?? ""}
        className="contents"
      >
        <NavigationContext.Provider value={navigation.status}>
          {children}
        </NavigationContext.Provider>
      </div>
    </RevisionContext.Provider>
  );
}

export function IncorporacaoBanner({ email }: { email: string }) {
  return (
    <div className="grid shrink-0 grid-cols-[3.75rem_minmax(0,1fr)_3.75rem] items-center gap-x-2 border-b border-border bg-accent-soft px-3 text-accent-foreground sm:grid-cols-[10rem_minmax(0,1fr)_10rem] sm:px-4 lg:px-7">
      <IncorporacaoAction targetId={null} />
      <p
        role="status"
        className="col-start-2 min-w-0 py-1 text-center text-xs leading-tight sm:text-sm"
      >
        Incorporando o usuário{" "}
        <strong className="wrap-anywhere">{email}</strong>
      </p>
    </div>
  );
}

export function IncorporacaoAction({ targetId }: { targetId: string | null }) {
  const revision = useContext(RevisionContext);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function change() {
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/incorporacao", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetId, expectedContext: revision }),
      });
      if (response.status === 409) {
        refreshAccessContext();
        return;
      }
      if (!response.ok) {
        throw new Error(
          targetId
            ? "Não foi possível incorporar este usuário."
            : "Não foi possível sair da incorporação.",
        );
      }
      const result = (await response.json()) as { revision: string };
      announceAccessContextChange(result.revision);
      window.location.replace("/");
    } catch (cause) {
      setError(
        cause instanceof Error && cause.message.startsWith("Não foi possível")
          ? cause.message
          : "Não foi possível atualizar a sessão. Tente novamente.",
      );
      setPending(false);
    }
  }

  return (
    <div className={targetId ? undefined : "min-w-0 justify-self-start"}>
      <Button
        type="button"
        variant="ghost"
        className={
          targetId
            ? "whitespace-nowrap text-secondary"
            : "min-h-11! gap-1.5 whitespace-nowrap px-1.5! py-0! text-xs sm:min-h-9! sm:text-sm pointer-coarse:min-h-11!"
        }
        aria-label={targetId ? undefined : "Sair da incorporação"}
        disabled={pending}
        onClick={() => void change()}
      >
        {targetId ? (
          "Incorporar"
        ) : (
          <>
            <IconArrowLeft size={18} aria-hidden="true" />
            <span className="sm:hidden">Sair</span>
            <span className="hidden sm:inline">Sair da incorporação</span>
          </>
        )}
      </Button>
      {error ? (
        <p role="alert" className="mt-1 text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
