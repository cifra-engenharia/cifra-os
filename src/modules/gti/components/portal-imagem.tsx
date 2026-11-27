"use client";

import { useCallback, useState } from "react";
import { IconChartBar, IconClipboardList } from "@tabler/icons-react";
import { enderecoWeb } from "../catalogo-endereco";
import type { PortalCartao } from "../catalogo-portais.repository";

const iconePorTipo = {
  PAINEIS_BI: IconChartBar,
  LINKS_FORMULARIOS: IconClipboardList,
};

export function PortalImagem({
  endereco,
  tipo,
}: {
  endereco: string | null;
  tipo: PortalCartao["tipo"];
}) {
  const [imagemComErro, setImagemComErro] = useState<string | null>(null);
  const src = enderecoWeb(endereco);
  const verificarImagem = useCallback(
    (imagem: HTMLImageElement | null) => {
      // A imagem pode falhar enquanto o navegador ainda carrega o React.
      if (imagem?.complete && imagem.naturalWidth === 0) setImagemComErro(src);
    },
    [src],
  );

  const Icone = iconePorTipo[tipo];

  return (
    <div className="relative grid min-w-0 place-items-center overflow-hidden border-r border-border/70 bg-surface-muted before:pointer-events-none before:absolute before:inset-0 before:bg-[linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] before:opacity-40 before:[background-size:1.5rem_1.5rem] @min-[34rem]:aspect-5/2 @min-[34rem]:border-r-0 @min-[34rem]:border-b">
      <span
        aria-hidden="true"
        className="relative grid size-9 place-items-center rounded-lg bg-accent-soft text-accent-foreground @min-[34rem]:size-11"
      >
        <Icone className="size-5 @min-[34rem]:size-6" stroke={1.6} />
      </span>
      {src && src !== imagemComErro && (
        // Unoptimized browser-only load for user-provided hosts.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          ref={verificarImagem}
          alt=""
          src={src}
          loading="lazy"
          referrerPolicy="no-referrer"
          className="absolute inset-0 size-full bg-surface-muted object-cover"
          onError={() => setImagemComErro(src)}
        />
      )}
    </div>
  );
}
