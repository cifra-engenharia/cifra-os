import "server-only";

import { prisma } from "@/core/database/prisma";
import { createConfiguracaoRuntime } from "@/modules/admin/configuracoes/runtime";

import { SupabaseCadastroPublicoAuthGateway } from "../gateways/supabase-cadastro-publico-auth.gateway";
import { PrismaCadastroPublicoRepository } from "../repositories/cadastro-publico.repository";
import { CadastroPublicoHmac } from "../security/hmac";
import { BootstrapUsuarioLocalService } from "./bootstrap-usuario-local.service";
import { ConfirmarCadastroPendenteService } from "./confirmar-cadastro-pendente.service";
import { ConsultarFuncionarioCadastroPublicoService } from "./consultar-funcionario.service";
import { GerenciarPendenciaCadastroPublicoService } from "./gerenciar-pendencia.service";
import { OrquestrarCadastroPublicoService } from "./orquestrar-cadastro-publico.service";
import { ConsumirRateLimitCadastroPublicoService } from "./rate-limit.service";
import { RegistrarInconsistenciaAuthService } from "./registrar-inconsistencia-auth.service";
import { TransicionarCadastroPendenteService } from "./transicionar-cadastro.service";

export function createCadastroPublicoRuntime() {
  const repository = new PrismaCadastroPublicoRepository(prisma);
  const rateLimit = new ConsumirRateLimitCadastroPublicoService(
    repository,
    new CadastroPublicoHmac(),
  );
  const gerenciarPendencia = new GerenciarPendenciaCadastroPublicoService(
    repository,
  );
  const transicionarPendencia = new TransicionarCadastroPendenteService(
    repository,
  );
  const seguranca = createConfiguracaoRuntime().seguranca;

  return {
    bootstrapUsuarioLocal: new BootstrapUsuarioLocalService(repository),
    confirmarCadastroPendente: new ConfirmarCadastroPendenteService(repository),
    consultarFuncionario: new ConsultarFuncionarioCadastroPublicoService(
      repository,
      rateLimit,
    ),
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
