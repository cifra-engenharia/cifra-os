import "server-only";
import { prisma } from "@/core/database/prisma";
import {
  hasPermission,
  requirePermission,
} from "@/modules/auth/authorization/authorization.server";
import { leitura, edicao, situacao } from "./service";
import { EnderecoRepository } from "./repository";
export const repo = new EnderecoRepository(prisma);
export async function acesso() {
  await requirePermission(leitura);
  const [editar, alterar] = await Promise.all([
    hasPermission(edicao),
    hasPermission(situacao),
  ]);
  return { editar, alterar };
}
