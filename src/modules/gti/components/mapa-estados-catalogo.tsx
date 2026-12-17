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
  destinos: {
    nome: string;
    href: string | null;
    marca: ReactNode;
    lotacao?: boolean;
  }[];
}) {
  return (
    <div className="@container max-w-6xl">
      <div className="grid items-center gap-4 @min-[42rem]:grid-cols-[minmax(0,1.65fr)_minmax(12rem,1fr)] @min-[42rem]:gap-5">
        <Card className="min-w-0 overflow-hidden">{mapa}</Card>

        <Card>
          <ul aria-label={rotuloDaLista} className="divide-y divide-border">
            {destinos.map(({ nome, href, marca, lotacao }) => (
              <li key={nome} className="first:rounded-t-2xl last:rounded-b-2xl">
                {href ? (
                  <Link
                    href={href}
                    prefetch={false}
                    className="flex min-h-14 items-center gap-3 rounded-[inherit] px-4 py-2.5 font-medium text-foreground hover:bg-surface-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus"
                  >
                    {marca}
                    <span className="min-w-0 flex-1">
                      {nome}
                      {lotacao && (
                        <span className="block text-xs text-accent-foreground">
                          Sua lotação
                        </span>
                      )}
                    </span>
                    <IconChevronRight
                      aria-hidden="true"
                      className="size-4 shrink-0 text-muted"
                    />
                  </Link>
                ) : (
                  <div className="flex min-h-14 items-center gap-3 px-4 py-2.5 font-medium text-secondary">
                    {marca}
                    {nome}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}

export function Mapa({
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

export function EstadoDestacado({
  uf,
  destaque = true,
  tamanhoDaSigla = 16,
}: {
  uf: Uf;
  destaque?: boolean;
  tamanhoDaSigla?: number;
}) {
  const { contorno, x, y } = estadosNoMapa[uf];

  return (
    <>
      <path
        d={contorno}
        vectorEffect="non-scaling-stroke"
        strokeLinejoin="round"
        className={
          destaque
            ? "fill-accent-soft stroke-accent-foreground/65 group-hover:fill-accent/30 group-hover:stroke-accent-foreground group-focus-visible:stroke-2 group-focus-visible:stroke-accent-foreground"
            : "fill-surface stroke-secondary/65 group-hover:fill-surface-muted group-focus-visible:stroke-2"
        }
      />
      <text
        aria-hidden="true"
        x={x}
        y={y}
        fontSize={tamanhoDaSigla}
        textAnchor="middle"
        dominantBaseline="central"
        className={`pointer-events-none font-semibold ${destaque ? "fill-accent-foreground" : "fill-secondary"}`}
      >
        {uf}
      </text>
    </>
  );
}

export function MapaEstadosCatalogo({
  estados,
  ufLotacao,
}: {
  estados: readonly EstadoLink[];
  ufLotacao: Uf | null;
}) {
  const podeAbrir = (uf: Uf) => ufLotacao === null || ufLotacao === uf;
  return (
    <ComposicaoDoMapa
      rotuloDaLista="Estados"
      mapa={
        <Mapa rotulo="Mapa por estado" role="group">
          {estados.map(({ uf, slug, nome }) =>
            podeAbrir(uf) ? (
              <Link
                key={uf}
                href={caminhoEstado(slug)}
                prefetch={false}
                aria-label={uf === ufLotacao ? nome + " · Sua lotação" : nome}
                className="group cursor-pointer focus-visible:outline-none"
              >
                <EstadoDestacado uf={uf} destaque={uf === ufLotacao} />
              </Link>
            ) : (
              <g key={uf} role="img" aria-label={nome}>
                <EstadoDestacado uf={uf} destaque={false} />
              </g>
            ),
          )}
        </Mapa>
      }
      destinos={estados.map(({ uf, slug, nome }) => ({
        nome,
        href: podeAbrir(uf) ? caminhoEstado(slug) : null,
        lotacao: uf === ufLotacao,
        marca: (
          <span
            aria-hidden="true"
            className={`inline-grid min-h-7 min-w-9 shrink-0 place-items-center rounded-md px-1.5 text-xs font-semibold ${uf === ufLotacao ? "bg-accent-soft text-accent-foreground" : "bg-surface-muted text-secondary"}`}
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
