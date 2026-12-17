"use client";
import {
  IconCopy,
  IconExternalLink,
  IconMapPin,
  IconChevronRight,
} from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { useState } from "react";
import { exibirCep, formatar, linkMaps, rua, type Postal } from "./service";

export function destino(d: Postal) {
  if (!linkMaps(d.mapa)) return "";
  const url = new URL(d.mapa);
  if (url.pathname !== "/maps/embed") return d.mapa;
  const cid = url.searchParams
    .get("pb")
    ?.match(/!1s0x[\da-f]+:(0x[\da-f]{1,16})!/i)?.[1];
  if (cid) return "https://www.google.com/maps?cid=" + BigInt(cid).toString();
  return (
    "https://www.google.com/maps/search/?api=1&query=" +
    encodeURIComponent(formatar(d))
  );
}
export function Acoes({
  d,
  compacto = false,
}: {
  d: Postal;
  compacto?: boolean;
}) {
  const [manual, setManual] = useState(false);
  const href = destino(d);
  const classe = "min-h-10! px-2! " + (compacto ? "" : "flex-1");
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        disabled={!d.logradouro}
        variant={compacto ? "outline" : "default"}
        aria-label={"Copiar endereço de " + d.nome}
        className={classe}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(formatar(d));
            setManual(false);
            toast.success("Endereço copiado.");
          } catch {
            setManual(true);
          }
        }}
      >
        <IconCopy size={17} />
        {!compacto && "Copiar"}
      </Button>
      <Button
        disabled={!href}
        variant="outline"
        className={classe}
        aria-label={"Abrir Maps para " + d.nome}
        onClick={() => window.open(href, "_blank", "noopener,noreferrer")}
      >
        <IconExternalLink size={17} />
        {!compacto && "Abrir Maps"}
      </Button>
      {manual && (
        <p className="basis-full text-sm" role="alert">
          Selecione e copie manualmente{" "}
          <span className="select-all">{formatar(d)}</span>
        </p>
      )}
    </div>
  );
}
export function Cartao({ d, abrir }: { d: Postal; abrir?: () => void }) {
  const titulo = (
    <>
      <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent-foreground">
        <IconMapPin size={22} />
      </span>
      <span>
        <strong className="block text-base">
          {d.nome || "Nome da unidade"}
        </strong>
        <span className="text-sm text-secondary">
          {[d.cidade, d.uf].filter(Boolean).join(" · ")}
        </span>
      </span>
      <IconChevronRight size={16} className="ml-auto shrink-0" />
    </>
  );
  return (
    <article className="flex min-w-0 flex-col gap-4 rounded-2xl border border-border bg-surface p-4 wrap-anywhere sm:p-5">
      {abrir ? (
        <button
          onClick={abrir}
          className="flex cursor-pointer items-center gap-3 text-left hover:underline"
        >
          {titulo}
        </button>
      ) : (
        <div className="flex items-center gap-3">{titulo}</div>
      )}
      <div className="grow text-sm leading-relaxed text-secondary">
        <p>{rua(d) || "Endereço a preencher"}</p>
        <p>
          {[d.bairro, [d.cidade, d.uf].filter(Boolean).join(", ")]
            .filter(Boolean)
            .join(" · ")}
        </p>
        <p>{d.cep ? "CEP " + exibirCep(d.cep) : "CEP a preencher"}</p>
      </div>
      <div className="border-t border-border pt-4">
        <Acoes d={d} />
      </div>
    </article>
  );
}
