import "server-only";

import { notFound } from "next/navigation";
import { cache } from "react";
import { z } from "zod";

import { prisma } from "@/core/database/prisma";
import { estadosLotacao, type UfLotacao } from "@/core/lotacao/estados";
import { requireLotacao } from "@/modules/auth/lotacao/lotacao.server";
import { enderecoWeb } from "./catalogo-endereco";
import { CatalogoPortaisRepository } from "./catalogo-portais.repository";

export const estadosCatalogo = Object.values(estadosLotacao);

export const areasCatalogo = [
  { codigo: "OPERACIONAL", slug: "operacional", nome: "Operacional" },
  { codigo: "COMERCIAL", slug: "comercial", nome: "Comercial" },
] as const;

function estadoCatalogo(slug: string, ufLotacao: UfLotacao | null) {
  const estado = estadosCatalogo.find((estado) => estado.slug === slug);
  if (!estado || (ufLotacao && estado.uf !== ufLotacao)) notFound();
  return estado;
}

export async function consultarEstadoCatalogo(slug: string) {
  const { ufLotacao } = await requireLotacao();
  return estadoCatalogo(slug, ufLotacao);
}

function areaCatalogo(slug: string) {
  return areasCatalogo.find((area) => area.slug === slug) ?? notFound();
}

const catalogo = new CatalogoPortaisRepository(prisma);

export const resolverEntradaAutenticada = cache(async () => {
  const { access } = await requireLotacao();
  const somentePortais =
    access.tipoUsuario === "REGULAR" &&
    (await catalogo.possuiApenasPortaisBasicos(access.usuarioId));
  return {
    access,
    inicio: somentePortais ? ("/portais" as const) : ("/" as const),
  };
});

export async function buscarPortaisCatalogo(
  leitor: Parameters<CatalogoPortaisRepository["buscar"]>[0],
  uf: UfLotacao | null,
  termo: string,
  limite: number,
) {
  const portais = await catalogo.buscar(leitor, uf, termo, limite);

  return portais
    .flatMap((portal) =>
      portal.locais.flatMap((local) => {
        const estado = estadosCatalogo.find(({ uf }) => uf === local.uf);
        const area = areasCatalogo.find(({ codigo }) => codigo === local.area);
        if (!estado || !area) return [];
        return [
          {
            titulo: portal.nome,
            contexto: `${estado.nome} · ${area.nome}`,
            href: `/portais/${estado.slug}/${area.slug}/${portal.id}`,
            miniatura: {
              endereco: enderecoWeb(portal.imagem),
              tipo: portal.tipo,
            },
          },
        ];
      }),
    )
    .slice(0, limite);
}

export async function listarPortaisCatalogo(
  estadoSlug: string,
  areaSlug: string,
) {
  const { access: leitor, ufLotacao } = await requireLotacao();
  const estado = estadoCatalogo(estadoSlug, ufLotacao);
  const area = areaCatalogo(areaSlug);
  const portais = await catalogo.listar(leitor, {
    uf: estado.uf,
    area: area.codigo,
  });
  return { estado, area, portais };
}

export async function obterPortalCatalogo(
  estadoSlug: string,
  areaSlug: string,
  id: string,
) {
  const { access: leitor, ufLotacao } = await requireLotacao();
  const estado = estadoCatalogo(estadoSlug, ufLotacao);
  const area = areaCatalogo(areaSlug);
  if (!z.uuid().safeParse(id).success) notFound();

  const portal = await catalogo.obter(
    leitor,
    { uf: estado.uf, area: area.codigo },
    id,
  );
  if (!portal) notFound();
  return { estado, area, portal };
}
