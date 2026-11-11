import "server-only";

import { prisma } from "@/core/database/prisma";
import {
  requireAdmin,
  requirePermission,
} from "@/modules/auth/authorization/authorization.server";
import { AuditoriaPolicyService } from "./auditoria-policy.service";

import { CONFIGURACOES_CATALOGO } from "./configuracoes.catalog";
import { PrismaConfiguracaoRepository } from "./configuracoes.repository";
import { ConfiguracaoService } from "./configuracoes.service";
import { SegurancaPolicyService } from "./seguranca-policy.service";

export function createConfiguracaoRuntime() {
  const configuracoes = new ConfiguracaoService(
    CONFIGURACOES_CATALOGO,
    new PrismaConfiguracaoRepository(prisma),
    requireAdmin,
  );
  return {
    catalogo: CONFIGURACOES_CATALOGO,
    configuracoes,
    seguranca: new SegurancaPolicyService(configuracoes),
    auditoria: new AuditoriaPolicyService(
      new PrismaConfiguracaoRepository(prisma),
      requirePermission,
    ),
  };
}
