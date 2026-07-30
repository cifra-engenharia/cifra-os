import type { CodigoInconsistenciaVinculoAuth } from "../domain/errors";
import type { CadastroPublicoRepository } from "../repositories/cadastro-publico.repository";
import { validateUuid } from "./validation";

export class RegistrarInconsistenciaAuthService {
  constructor(private readonly repository: CadastroPublicoRepository) {}

  async execute(input: {
    requestId: string;
    codigo: CodigoInconsistenciaVinculoAuth;
  }): Promise<void> {
    const requestId = validateUuid(input.requestId);

    await this.repository.withTransaction((transaction) =>
      transaction.createTechnicalAuthAudit({
        requestId,
        codigo: input.codigo,
      }),
    );
  }
}
