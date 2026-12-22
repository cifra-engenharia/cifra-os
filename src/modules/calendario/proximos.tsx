"use client";
import Link from "next/link";
import { IconCalendar, IconChevronRight } from "@tabler/icons-react";
import { LoadingIndicator } from "@/components/ui/loading-indicator";
import { card, row, useDados } from "./ui";
import type { Proximo } from "./service";
import { cores, dataBR } from "./visual";
const link = (e: Proximo) =>
  "/calendario?mes=" + e.inicio.slice(0, 7) + "&evento=" + e.id;
export function Proximos() {
  const { data, error } = useDados<{ eventos: Proximo[]; restantes: number }>(
    "proximos",
  );
  return (
    <section className={card + " flex min-w-0 flex-col gap-3 p-4"}>
      <Link className={row + " font-semibold"} href="/calendario">
        <IconCalendar size={19} />
        Próximos eventos
        <IconChevronRight className="ml-auto" size={18} />
      </Link>
      {error ? (
        <p role="alert">Não foi possível consultar a agenda.</p>
      ) : !data ? (
        <LoadingIndicator label="Carregando eventos" />
      ) : !data.eventos.length ? (
        <p className="text-sm text-secondary">Nenhum evento previsto.</p>
      ) : (
        <div>
          {data.eventos.map((e) => (
            <Link
              key={e.id}
              href={link(e)}
              className="flex min-h-9 items-center gap-3 border-b border-border px-1 text-sm hover:underline"
            >
              <span
                className={
                  "size-3 shrink-0 rounded-full border-4 " + cores[e.categoria]
                }
              />
              <span className="min-w-0 truncate">{e.titulo}</span>
              <span className="ml-auto shrink-0 text-xs text-secondary">
                {dataBR(e.inicio).slice(0, 5)}{" "}
                {!e.diaInteiro && e.inicio.slice(11)}
              </span>
            </Link>
          ))}
          {data.restantes > 0 && (
            <p className="pt-3 text-sm text-secondary">
              Há mais {data.restantes}{" "}
              {data.restantes === 1 ? "evento" : "eventos"} no calendário.
            </p>
          )}
        </div>
      )}
      <Link
        href="/calendario"
        className="mt-auto rounded-xl border border-border p-2 text-center text-sm font-semibold"
      >
        Ver calendário
      </Link>
    </section>
  );
}
