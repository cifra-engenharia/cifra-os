import "server-only";

import { redirect } from "next/navigation";
import { cache } from "react";
import { isUfLotacao } from "@/core/lotacao/estados";
import { prisma } from "@/core/database/prisma";
import { requirePrivateRouteAccess } from "../session/private-route.server";
import { LotacaoRepository } from "./lotacao.repository";

export const lotacao = new LotacaoRepository(prisma);

export const requireLotacao = cache(async () => {
  const access = await requirePrivateRouteAccess();
  if (access.tipoUsuario === "ADMIN") return { access, ufLotacao: null };

  const ufLotacao = await lotacao.obter(access.usuarioId);
  if (!isUfLotacao(ufLotacao)) redirect("/informar-lotacao");

  return { access, ufLotacao };
});
