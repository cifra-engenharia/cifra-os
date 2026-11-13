"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};
const clientSnapshot = () => true;
const serverSnapshot = () => false;

export function UltimoLogin({ value }: { value: string | null }) {
  // O servidor pode ter outro fuso. Formatar só no navegador evita divergência
  // entre o HTML inicial e a hidratação, sem esconder avisos do React.
  const mounted = useSyncExternalStore(
    subscribe,
    clientSnapshot,
    serverSnapshot,
  );
  if (value === null) return <>Indisponível</>;
  return (
    <time dateTime={value}>
      {mounted
        ? new Intl.DateTimeFormat("pt-BR", {
            dateStyle: "short",
            timeStyle: "short",
          }).format(new Date(value))
        : "Carregando…"}
    </time>
  );
}
