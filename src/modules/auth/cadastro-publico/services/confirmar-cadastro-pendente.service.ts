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
import { normalizeCorporateEmail } from "../security/normalization";
import { validateUuid } from "./validation";

export type ResultadoConfirmacaoTransacional =
  | {
      status: "CONFIRMADO";
      output: ConfirmarCadastroPendenteOutput;
      ufLotacao: string | null;
      nome: string | null;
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
      funcionarioId:
        input.funcionarioId === null
          ? null
          : validateIdentityUuid(
              input.funcionarioId,
              "METADATA_FUNCIONARIO_INVALIDA",
            ),
      email: normalizeCorporateEmail(input.email),
      requestId: validateUuid(input.requestId),
      cadastroPendenteId: input.cadastroPendenteId,
    };
  }

  async acquireLocks(
    transaction: CadastroPublicoTransaction,
    input: ConfirmarCadastroPendenteInput,
  ): Promise<void> {
    const keys = [`cadastro-publico:auth-user:${input.authUserId}`];
    if (input.funcionarioId !== null) {
      keys.push(`cadastro-publico:funcionario:${input.funcionarioId}`);
    }
    await transaction.acquireAdvisoryLocks(keys);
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

    if (input.funcionarioId !== null) {
      const funcionario = await transaction.findFuncionarioById(
        input.funcionarioId,
      );
      if (!funcionario?.possuiVinculoAtivo) {
        return { status: "INCONSISTENTE", codigo: "FUNCIONARIO_INATIVO" };
      }
    }

    if (pending.funcionarioId === null && pending.email !== input.email) {
      const localUser =
        pending.status === StatusCadastroPendente.CONFIRMADO
          ? await transaction.findLocalUserByAuthUserId(input.authUserId)
          : null;
      if (localUser?.email !== input.email) {
        return { status: "INCONSISTENTE", codigo: "EMAIL_DIVERGENTE" };
      }
    }

    if (
      pending.funcionarioId === null &&
      input.cadastroPendenteId !== undefined &&
      pending.id !== input.cadastroPendenteId
    ) {
      return { status: "INCONSISTENTE", codigo: "PROVA_NAVEGADOR_INVALIDA" };
    }

    if (pending.status === StatusCadastroPendente.CONFIRMADO) {
      return {
        status: "CONFIRMADO",
        ufLotacao: pending.ufLotacao,
        nome: pending.nome,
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

    if (
      pending.funcionarioId === null &&
      input.cadastroPendenteId === undefined
    ) {
      return { status: "INCONSISTENTE", codigo: "PROVA_NAVEGADOR_INVALIDA" };
    }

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
      ufLotacao: confirmed.ufLotacao,
      nome: confirmed.nome,
      output: {
        cadastroPendenteId: confirmed.id,
        status: "CONFIRMADO",
        reutilizada: false,
      },
    };
  }
}
