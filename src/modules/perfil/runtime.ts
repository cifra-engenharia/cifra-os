import "server-only";

import { prisma } from "@/core/database/prisma";
import { createConfiguracaoRuntime } from "@/modules/admin/configuracoes/runtime";

import { SupabasePerfilAuthGateway } from "./perfil.auth.gateway";
import { PrismaPerfilRepository } from "./perfil.repository";
import { PerfilService } from "./perfil.service";

import { SenhaService } from "./senha.service";
import { SenhaRepository } from "./senha.repository";

export function createPerfilRuntime() {
  return new PerfilService(new PrismaPerfilRepository(prisma));
}

export function createSenhaRuntime() {
  return new SenhaService(
    new SenhaRepository(prisma),
    new SupabasePerfilAuthGateway(),
    createConfiguracaoRuntime().seguranca,
  );
}
