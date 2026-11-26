import {
  IconBriefcase,
  IconChevronRight,
  IconSettings,
} from "@tabler/icons-react";
import Link from "next/link";
import { type ReactNode, useId } from "react";

import { Card } from "@/components/ui/card";

import { contornosVizinhos, estadosNoMapa } from "../mapa-estados";

type Uf = keyof typeof estadosNoMapa;

type EstadoLink = {
  uf: Uf;
  slug: string;
  nome: string;
};

const iconesDasAreas = {
  OPERACIONAL: IconSettings,
  COMERCIAL: IconBriefcase,
};

type AreaLink = {
  codigo: keyof typeof iconesDasAreas;
  slug: string;
  nome: string;
};

function caminhoEstado(slug: string) {
  return "/portais/" + slug;
}

function ComposicaoDoMapa({
  mapa,
  rotuloDaLista,
  destinos,
}: {
  mapa: ReactNode;
  rotuloDaLista: string;
  destinos: { nome: string; href: string; marca: ReactNode }[];
}) {
  return (
    <div className="@container max-w-6xl">
      <div className="grid items-center gap-4 @min-[42rem]:grid-cols-[minmax(0,1.65fr)_minmax(12rem,1fr)] @min-[42rem]:gap-5">
        <Card className="min-w-0 overflow-hidden">{mapa}</Card>

        <Card>
          <ul aria-label={rotuloDaLista} className="divide-y divide-border">
            {destinos.map(({ nome, href, marca }) => (
              <li key={href} className="first:rounded-t-2xl last:rounded-b-2xl">
                <Link
                  href={href}
                  prefetch={false}
                  className="flex min-h-14 items-center gap-3 rounded-[inherit] px-4 py-2.5 font-medium text-foreground hover:bg-surface-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus"
                >
                  {marca}
                  <span className="min-w-0 flex-1">{nome}</span>
                  <IconChevronRight
                    aria-hidden="true"
                    className="size-4 shrink-0 text-muted"
                  />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}

function Mapa({
  rotulo,
  role,
  recorte = "0 0 440 236",
  contornosExtras = {},
  children,
}: {
  rotulo: string;
  role: "group" | "img";
  recorte?: string;
  contornosExtras?: Record<string, string>;
  children: ReactNode;
}) {
  const grade = useId();
  const contornos = { ...contornosVizinhos, ...contornosExtras };

  return (
    <svg
      aria-label={rotulo}
      role={role}
      viewBox={recorte}
      className="block h-auto w-full"
    >
      <defs>
        <pattern
          id={grade}
          width="20"
          height="20"
          patternUnits="userSpaceOnUse"
        >
          <path d="M20 0H0V20" className="fill-none stroke-border/45" />
        </pattern>
      </defs>
      <g aria-hidden="true">
        <rect width="440" height="236" fill={"url(#" + grade + ")"} />
        {Object.entries(contornos).map(([uf, d]) => (
          <path
            key={uf}
            d={d}
            vectorEffect="non-scaling-stroke"
            className="fill-surface-muted stroke-border"
          />
        ))}
      </g>
      {children}
    </svg>
  );
}

function EstadoDestacado({
  uf,
  tamanhoDaSigla = 16,
}: {
  uf: Uf;
  tamanhoDaSigla?: number;
}) {
  const { contorno, x, y } = estadosNoMapa[uf];

  return (
    <>
      <path
        d={contorno}
        vectorEffect="non-scaling-stroke"
        strokeLinejoin="round"
        className="fill-accent-soft stroke-accent-foreground/65 group-hover:fill-accent/30 group-hover:stroke-accent-foreground group-focus-visible:stroke-2 group-focus-visible:stroke-accent-foreground"
      />
      <text
        aria-hidden="true"
        x={x}
        y={y}
        fontSize={tamanhoDaSigla}
        textAnchor="middle"
        dominantBaseline="central"
        className="pointer-events-none fill-accent-foreground font-semibold"
      >
        {uf}
      </text>
    </>
  );
}

export function MapaEstadosCatalogo({
  estados,
}: {
  estados: readonly EstadoLink[];
}) {
  return (
    <ComposicaoDoMapa
      rotuloDaLista="Estados"
      mapa={
        <Mapa rotulo="Mapa por estado" role="group">
          {estados.map(({ uf, slug, nome }) => (
            <Link
              key={uf}
              href={caminhoEstado(slug)}
              prefetch={false}
              aria-label={nome}
              className="group cursor-pointer focus-visible:outline-none"
            >
              <EstadoDestacado uf={uf} />
            </Link>
          ))}
        </Mapa>
      }
      destinos={estados.map(({ uf, slug, nome }) => ({
        nome,
        href: caminhoEstado(slug),
        marca: (
          <span
            aria-hidden="true"
            className="inline-grid min-h-7 min-w-9 shrink-0 place-items-center rounded-md bg-surface-muted px-1.5 text-xs font-semibold text-secondary"
          >
            {uf}
          </span>
        ),
      }))}
    />
  );
}

export function MapaAreasCatalogo({
  estado,
  areas,
}: {
  estado: EstadoLink;
  areas: readonly AreaLink[];
}) {
  const { recorte, tamanhoDaSigla } = estadosNoMapa[estado.uf];
  const outrosEstados = Object.fromEntries(
    Object.entries(estadosNoMapa)
      .filter(([uf]) => uf !== estado.uf)
      .map(([uf, { contorno }]) => [uf, contorno]),
  );

  return (
    <ComposicaoDoMapa
      rotuloDaLista={"Áreas de " + estado.nome}
      mapa={
        <Mapa
          rotulo={"Mapa de " + estado.nome}
          role="img"
          recorte={recorte}
          contornosExtras={outrosEstados}
        >
          <EstadoDestacado uf={estado.uf} tamanhoDaSigla={tamanhoDaSigla} />
        </Mapa>
      }
      destinos={areas.map(({ codigo, nome, slug }) => {
        const Icone = iconesDasAreas[codigo];
        return {
          nome,
          href: caminhoEstado(estado.slug) + "/" + slug,
          marca: (
            <span
              aria-hidden="true"
              className="grid size-9 shrink-0 place-items-center rounded-md bg-accent-soft text-accent-foreground"
            >
              <Icone className="size-5" />
            </span>
          ),
        };
      })}
    />
  );
}
