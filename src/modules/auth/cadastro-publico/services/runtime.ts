import "server-only";

import { prisma } from "@/core/database/prisma";

import { PrismaCadastroPublicoRepository } from "../repositories/cadastro-publico.repository";
import { BootstrapUsuarioLocalService } from "./bootstrap-usuario-local.service";
import { ConfirmarCadastroPendenteService } from "./confirmar-cadastro-pendente.service";
import { RegistrarInconsistenciaAuthService } from "./registrar-inconsistencia-auth.service";

export function createCadastroPublicoRuntime() {
  const repository = new PrismaCadastroPublicoRepository(prisma);

  return {
    bootstrapUsuarioLocal: new BootstrapUsuarioLocalService(repository),
    confirmarCadastroPendente: new ConfirmarCadastroPendenteService(repository),
    registrarInconsistenciaAuth: new RegistrarInconsistenciaAuthService(
      repository,
    ),
  };
}
