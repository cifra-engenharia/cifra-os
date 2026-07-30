import {
  type CodigoFalhaCadastroPendente,
  Prisma,
  StatusCadastroPendente,
} from "@/generated/prisma/client";

import { CadastroPublicoError } from "../domain/errors";
import type {
  FalharCadastroInput,
  TransicionarCadastroInput,
  VincularAuthUserInput,
} from "../domain/types";
import type {
  CadastroPublicoRepository,
  CadastroPublicoTransaction,
} from "../repositories/cadastro-publico.repository";
import { validateUuid } from "./validation";

function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

export class TransicionarCadastroPendenteService {
  constructor(private readonly repository: CadastroPublicoRepository) {}

  async vincularAuthUser(input: VincularAuthUserInput) {
    const cadastroPendenteId = validateUuid(input.cadastroPendenteId);
    const authUserId = validateUuid(input.authUserId);

    try {
      return await this.repository.withTransaction(async (transaction) => {
        await transaction.acquireAdvisoryLocks([
          `cadastro-publico:pendencia:${cadastroPendenteId}`,
        ]);

        const pending = await this.requirePending(
          transaction,
          cadastroPendenteId,
          input.versao,
        );
        const now = await transaction.getDatabaseNow();
        const updated = await transaction.bindAuthUser({
          cadastroPendenteId,
          authUserId,
          versao: pending.versao,
          now,
        });

        if (!updated) {
          throw new CadastroPublicoError("VERSAO_CONFLITANTE");
        }

        return updated;
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new CadastroPublicoError("AUTH_USER_ID_CONFLITANTE");
      }

      throw error;
    }
  }

  async confirmar(input: TransicionarCadastroInput) {
    return this.transition(input, StatusCadastroPendente.CONFIRMADO);
  }

  async expirar(input: TransicionarCadastroInput) {
    return this.transition(input, StatusCadastroPendente.EXPIRADO);
  }

  async falhar(input: FalharCadastroInput) {
    return this.transition(
      input,
      StatusCadastroPendente.FALHA,
      input.codigoFalha,
    );
  }

  private async transition(
    input: TransicionarCadastroInput,
    status: Exclude<
      StatusCadastroPendente,
      typeof StatusCadastroPendente.PENDENTE
    >,
    codigoFalha?: CodigoFalhaCadastroPendente,
  ) {
    const cadastroPendenteId = validateUuid(input.cadastroPendenteId);
    const requestId = validateUuid(input.requestId);

    return this.repository.withTransaction(async (transaction) => {
      await transaction.acquireAdvisoryLocks([
        `cadastro-publico:pendencia:${cadastroPendenteId}`,
      ]);

      const pending = await this.requirePending(
        transaction,
        cadastroPendenteId,
        input.versao,
      );

      if (status === StatusCadastroPendente.CONFIRMADO && !pending.authUserId) {
        throw new CadastroPublicoError("TRANSICAO_INVALIDA");
      }

      if (
        status === StatusCadastroPendente.FALHA &&
        codigoFalha === undefined
      ) {
        throw new CadastroPublicoError("TRANSICAO_INVALIDA");
      }

      const now = await transaction.getDatabaseNow();
      const updated = await transaction.transitionPending({
        cadastroPendenteId,
        versao: pending.versao,
        status,
        now,
        codigoFalha,
      });

      if (!updated) {
        throw new CadastroPublicoError("VERSAO_CONFLITANTE");
      }

      const timestampData =
        status === StatusCadastroPendente.CONFIRMADO
          ? { confirmado_em: now.toISOString() }
          : status === StatusCadastroPendente.EXPIRADO
            ? { expirado_em: now.toISOString() }
            : {
                falha_em: now.toISOString(),
                codigo_falha: codigoFalha,
              };

      await transaction.createAudit({
        cadastroPendenteId,
        acao: "ALTERACAO_STATUS",
        requestId,
        versaoEntidade: updated.versao,
        dadosAnteriores: {
          status: StatusCadastroPendente.PENDENTE,
        },
        dadosNovos: {
          status,
          ...timestampData,
        },
        camposAlterados: ["status", ...Object.keys(timestampData)],
      });

      return updated;
    });
  }

  private async requirePending(
    transaction: CadastroPublicoTransaction,
    cadastroPendenteId: string,
    versao: number,
  ) {
    const pending = await transaction.findPendingById(cadastroPendenteId);

    if (!pending) {
      throw new CadastroPublicoError("PENDENCIA_NAO_ENCONTRADA");
    }

    if (pending.status !== StatusCadastroPendente.PENDENTE) {
      throw new CadastroPublicoError("TRANSICAO_INVALIDA");
    }

    if (pending.versao !== versao) {
      throw new CadastroPublicoError("VERSAO_CONFLITANTE");
    }

    return pending;
  }
}
