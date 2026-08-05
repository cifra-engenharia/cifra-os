import { StatusCadastroPendente } from "@/generated/prisma/client";

import {
  CadastroPublicoError,
  type CodigoInconsistenciaVinculoAuth,
  InconsistenciaVinculoAuthError,
} from "../domain/errors";
import type {
  ConfirmarCadastroPendenteInput,
  ConfirmarCadastroPendenteOutput,
} from "../domain/types";
import type {
  CadastroPublicoRepository,
  CadastroPublicoTransaction,
} from "../repositories/cadastro-publico.repository";
import { validateUuid } from "./validation";

export type ResultadoConfirmacaoTransacional =
  | {
      status: "CONFIRMADO";
      output: ConfirmarCadastroPendenteOutput;
    }
  | {
      status: "INCONSISTENTE";
      codigo: CodigoInconsistenciaVinculoAuth;
    };

function validateIdentityUuid(
  value: string,
  code: CodigoInconsistenciaVinculoAuth,
): string {
  try {
    return validateUuid(value);
  } catch {
    throw new InconsistenciaVinculoAuthError(code);
  }
}

export class ConfirmarCadastroPendenteService {
  constructor(private readonly repository: CadastroPublicoRepository) {}

  async execute(
    input: ConfirmarCadastroPendenteInput,
  ): Promise<ConfirmarCadastroPendenteOutput> {
    const validated = this.validateInput(input);
    const result = await this.repository.withTransaction(
      async (transaction) => {
        await this.acquireLocks(transaction, validated);
        return this.executeInTransaction(transaction, validated);
      },
    );

    if (result.status === "INCONSISTENTE") {
      throw new InconsistenciaVinculoAuthError(result.codigo);
    }

    return result.output;
  }

  validateInput(
    input: ConfirmarCadastroPendenteInput,
  ): ConfirmarCadastroPendenteInput {
    return {
      authUserId: validateIdentityUuid(
        input.authUserId,
        "AUTH_USER_DIVERGENTE",
      ),
      funcionarioId: validateIdentityUuid(
        input.funcionarioId,
        "METADATA_FUNCIONARIO_INVALIDA",
      ),
      requestId: validateUuid(input.requestId),
    };
  }

  async acquireLocks(
    transaction: CadastroPublicoTransaction,
    input: ConfirmarCadastroPendenteInput,
  ): Promise<void> {
    await transaction.acquireAdvisoryLocks([
      `cadastro-publico:auth-user:${input.authUserId}`,
      `cadastro-publico:funcionario:${input.funcionarioId}`,
    ]);
  }

  async executeInTransaction(
    transaction: CadastroPublicoTransaction,
    input: ConfirmarCadastroPendenteInput,
  ): Promise<ResultadoConfirmacaoTransacional> {
    const pending = await transaction.findPendingByAuthUserId(input.authUserId);

    if (!pending) {
      return {
        status: "INCONSISTENTE",
        codigo: "PENDENCIA_NAO_ENCONTRADA",
      };
    }

    if (pending.authUserId !== input.authUserId) {
      return {
        status: "INCONSISTENTE",
        codigo: "AUTH_USER_DIVERGENTE",
      };
    }

    if (pending.funcionarioId !== input.funcionarioId) {
      return {
        status: "INCONSISTENTE",
        codigo: "FUNCIONARIO_DIVERGENTE",
      };
    }

    const funcionario = await transaction.findFuncionarioById(
      input.funcionarioId,
    );

    if (!funcionario?.possuiVinculoAtivo) {
      return {
        status: "INCONSISTENTE",
        codigo: "FUNCIONARIO_INATIVO",
      };
    }

    if (pending.status === StatusCadastroPendente.CONFIRMADO) {
      return {
        status: "CONFIRMADO",
        output: {
          cadastroPendenteId: pending.id,
          status: "CONFIRMADO",
          reutilizada: true,
        },
      };
    }

    if (pending.status !== StatusCadastroPendente.PENDENTE) {
      return {
        status: "INCONSISTENTE",
        codigo: "STATUS_PENDENCIA_INCOMPATIVEL",
      };
    }

    const now = await transaction.getDatabaseNow();

    if (pending.expiraEm <= now) {
      const expired = await transaction.transitionPending({
        cadastroPendenteId: pending.id,
        versao: pending.versao,
        status: StatusCadastroPendente.EXPIRADO,
        now,
      });

      if (!expired) {
        throw new CadastroPublicoError("VERSAO_CONFLITANTE");
      }

      await transaction.createAudit({
        cadastroPendenteId: expired.id,
        acao: "ALTERACAO_STATUS",
        requestId: input.requestId,
        versaoEntidade: expired.versao,
        dadosAnteriores: { status: StatusCadastroPendente.PENDENTE },
        dadosNovos: {
          status: StatusCadastroPendente.EXPIRADO,
          expirado_em: now.toISOString(),
        },
        camposAlterados: ["status", "expirado_em"],
      });

      return {
        status: "INCONSISTENTE",
        codigo: "STATUS_PENDENCIA_INCOMPATIVEL",
      };
    }

    const confirmed = await transaction.transitionPending({
      cadastroPendenteId: pending.id,
      versao: pending.versao,
      status: StatusCadastroPendente.CONFIRMADO,
      now,
    });

    if (!confirmed) {
      throw new CadastroPublicoError("VERSAO_CONFLITANTE");
    }

    await transaction.createAudit({
      cadastroPendenteId: confirmed.id,
      acao: "ALTERACAO_STATUS",
      requestId: input.requestId,
      versaoEntidade: confirmed.versao,
      dadosAnteriores: { status: StatusCadastroPendente.PENDENTE },
      dadosNovos: {
        status: StatusCadastroPendente.CONFIRMADO,
        confirmado_em: now.toISOString(),
      },
      camposAlterados: ["status", "confirmado_em"],
    });

    return {
      status: "CONFIRMADO",
      output: {
        cadastroPendenteId: confirmed.id,
        status: "CONFIRMADO",
        reutilizada: false,
      },
    };
  }
}
