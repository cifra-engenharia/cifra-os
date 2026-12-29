import "server-only";
import { after } from "next/server";
import { processarCadastro } from "@/modules/admin/notificacoes/entregas.runtime";

import { isBasicPortalsSignupEnabled } from "@/core/config/env-server";
import { prisma } from "@/core/database/prisma";
import { createConfiguracaoRuntime } from "@/modules/admin/configuracoes/runtime";

import { SupabaseCadastroPublicoAuthGateway } from "../gateways/supabase-cadastro-publico-auth.gateway";
import { PrismaCadastroPublicoRepository } from "../repositories/cadastro-publico.repository";
import { BootstrapUsuarioLocalService } from "./bootstrap-usuario-local.service";
import { ConfirmarCadastroPendenteService } from "./confirmar-cadastro-pendente.service";
import { GerenciarPendenciaCadastroPublicoService } from "./gerenciar-pendencia.service";
import { OrquestrarCadastroPublicoService } from "./orquestrar-cadastro-publico.service";
import { RegistrarInconsistenciaAuthService } from "./registrar-inconsistencia-auth.service";
import { TransicionarCadastroPendenteService } from "./transicionar-cadastro.service";

export function createCadastroPublicoRuntime() {
  const repository = new PrismaCadastroPublicoRepository(prisma);
  const gerenciarPendencia = new GerenciarPendenciaCadastroPublicoService(
    repository,
  );
  const transicionarPendencia = new TransicionarCadastroPendenteService(
    repository,
  );
  const seguranca = createConfiguracaoRuntime().seguranca;

  return {
    bootstrapUsuarioLocal: new BootstrapUsuarioLocalService(
      repository,
      isBasicPortalsSignupEnabled(),
      (eventoId) => after(() => processarCadastro(eventoId)),
    ),
    confirmarCadastroPendente: new ConfirmarCadastroPendenteService(repository),
    orquestrarCadastro: new OrquestrarCadastroPublicoService(
      gerenciarPendencia,
      transicionarPendencia,
      new SupabaseCadastroPublicoAuthGateway(),
      undefined,
      undefined,
      seguranca,
    ),
    registrarInconsistenciaAuth: new RegistrarInconsistenciaAuthService(
      repository,
    ),
  };
}
