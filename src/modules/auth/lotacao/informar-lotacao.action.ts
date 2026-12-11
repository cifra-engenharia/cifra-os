"use server";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { isUfLotacao } from "@/core/lotacao/estados";
import { registerFormAccessContext } from "../incorporacao/request-context.server";
import { requirePrivateRouteAccess } from "../session/private-route.server";
import { lotacao } from "./lotacao.server";

export async function informarLotacao(_: string | null, dados: FormData) {
  await registerFormAccessContext(dados);
  const access = await requirePrivateRouteAccess();
  if (access.tipoUsuario === "ADMIN") redirect("/portais");

  const uf = dados.get("ufLotacao");
  if (!isUfLotacao(uf)) return "Selecione seu estado de lotação.";

  await lotacao.registrarInicial(access.usuarioId, uf, randomUUID());
  redirect("/portais");
}
