import { CONTEXTO_ACESSO, CONTEXTO_DESATUALIZADO } from "./incorporacao";

export const accessContextSyncKey = "cifra:incorporacao";

export function announceAccessContextChange(revision?: string) {
  try {
    window.localStorage.setItem(
      accessContextSyncKey,
      revision ?? crypto.randomUUID(),
    );
  } catch {
    // Tabs also revalidate when they return to the foreground.
  }
}

let refreshing = false;

export function refreshAccessContext() {
  if (refreshing) return;
  refreshing = true;
  announceAccessContextChange();
  window.location.replace("/");
}

export async function fetchWithAccessContext(url: string, init?: RequestInit) {
  const context =
    typeof document === "undefined"
      ? undefined
      : document.getElementById("cifra-contexto-acesso")?.dataset.revision;
  if (context === undefined || !url.startsWith("/api/")) {
    return init ? fetch(url, init) : fetch(url);
  }

  const headers = new Headers(init?.headers);
  headers.set(CONTEXTO_ACESSO, context);
  const response = await fetch(url, { ...init, headers });
  if (
    response.headers.get(CONTEXTO_DESATUALIZADO) === "1" ||
    (context && response.status === 401)
  ) {
    refreshAccessContext();
  }
  return response;
}
