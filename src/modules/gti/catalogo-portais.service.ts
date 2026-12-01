import "server-only";

import { notFound } from "next/navigation";
import { cache } from "react";
import { z } from "zod";

import { prisma } from "@/core/database/prisma";
import { requirePrivateRouteAccess } from "@/modules/auth/session/private-route.server";
import { CatalogoPortaisRepository } from "./catalogo-portais.repository";

export const estadosCatalogo = [
  { uf: "AL", slug: "alagoas", nome: "Alagoas" },
  { uf: "SE", slug: "sergipe", nome: "Sergipe" },
  { uf: "PE", slug: "pernambuco", nome: "Pernambuco" },
] as const;

export const areasCatalogo = [
  { codigo: "OPERACIONAL", slug: "operacional", nome: "Operacional" },
  { codigo: "COMERCIAL", slug: "comercial", nome: "Comercial" },
] as const;

export function estadoCatalogo(slug: string) {
  return estadosCatalogo.find((estado) => estado.slug === slug) ?? notFound();
}

function areaCatalogo(slug: string) {
  return areasCatalogo.find((area) => area.slug === slug) ?? notFound();
}

const catalogo = new CatalogoPortaisRepository(prisma);

export const resolverEntradaAutenticada = cache(async () => {
  const access = await requirePrivateRouteAccess();
  const somentePortais =
    access.tipoUsuario === "REGULAR" &&
    (await catalogo.possuiApenasPortaisBasicos(access.usuarioId));
  return {
    access,
    inicio: somentePortais ? ("/portais" as const) : ("/" as const),
  };
});

export async function listarPortaisCatalogo(
  estadoSlug: string,
  areaSlug: string,
) {
  const leitor = await requirePrivateRouteAccess();
  const estado = estadoCatalogo(estadoSlug);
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
  const leitor = await requirePrivateRouteAccess();
  const estado = estadoCatalogo(estadoSlug);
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
