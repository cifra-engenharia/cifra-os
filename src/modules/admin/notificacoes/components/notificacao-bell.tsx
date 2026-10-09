"use client";
import { IconBell } from "@tabler/icons-react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { notificacaoCountOptions } from "../notificacoes.queries";
export function NotificacaoBell() {
  const query = useQuery(notificacaoCountOptions);
  const count = query.isError ? undefined : query.data?.novas;
  const description = query.isError
    ? "contador indisponível"
    : count === undefined
      ? "carregando contador"
      : count === 0
        ? "nenhuma nova"
        : `${count} ${count === 1 ? "nova" : "novas"}`;
  return (
    <Link
      href="/notificacoes"
      aria-label={`Notificações, ${description}`}
      title={`Notificações, ${description}`}
      className="relative grid size-9 shrink-0 place-items-center rounded-lg border border-border bg-surface-muted text-secondary hover:bg-accent-soft hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
    >
      <IconBell aria-hidden="true" size={19} stroke={1.8} />
      {count !== undefined && count > 0 ? (
        <span
          aria-hidden="true"
          className="absolute -right-1 -top-1 min-w-4 rounded-full bg-accent px-1 text-center text-[10px] font-bold leading-4 text-accent-contrast"
        >
          {count > 99 ? "99+" : count}
        </span>
      ) : null}
    </Link>
  );
}
