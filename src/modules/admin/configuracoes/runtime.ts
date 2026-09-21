import "server-only";

import { prisma } from "@/core/database/prisma";

import { CONFIGURACOES_CATALOGO } from "./configuracoes.catalog";
import { PrismaConfiguracaoRepository } from "./configuracoes.repository";
import { ConfiguracaoService } from "./configuracoes.service";

export function createConfiguracaoRuntime() {
  return {
    catalogo: CONFIGURACOES_CATALOGO,
    configuracoes: new ConfiguracaoService(
      CONFIGURACOES_CATALOGO,
      new PrismaConfiguracaoRepository(prisma),
    ),
  };
}
