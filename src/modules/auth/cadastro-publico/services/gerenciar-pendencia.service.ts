import { Prisma, StatusCadastroPendente } from "@/generated/prisma/client";

import { CadastroPublicoError } from "../domain/errors";
import type {
  CadastroPendenteRecord,
  CompensarReenvioInput,
  GerenciarPendenciaInput,
  GerenciarPendenciaOutput,
} from "../domain/types";
import type {
  CadastroPublicoTransaction,
  CadastroPublicoRepository,
} from "../repositories/cadastro-publico.repository";
import { normalizeCorporateEmail } from "../security/normalization";
import { addHours, validateUuid } from "./validation";

function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

export class GerenciarPendenciaCadastroPublicoService {
  constructor(private readonly repository: CadastroPublicoRepository) {}

  async execute(
    input: GerenciarPendenciaInput,
  ): Promise<GerenciarPendenciaOutput> {
    const funcionarioId = validateUuid(input.funcionarioId);
    const requestId = validateUuid(input.requestId);
    const email = normalizeCorporateEmail(input.email);

    try {
      return await this.repository.withTransaction(async (transaction) => {
        await transaction.acquireAdvisoryLocks([
          `cadastro-publico:email:${email}`,
          `cadastro-publico:funcionario:${funcionarioId}`,
        ]);

        const now = await transaction.getDatabaseNow();
        const funcionario =
          await transaction.findFuncionarioById(funcionarioId);

        if (
          !funcionario ||
          !funcionario.possuiVinculoAtivo ||
          funcionario.possuiUsuario
        ) {
          throw new CadastroPublicoError("FUNCIONARIO_NAO_ELEGIVEL");
        }

        let pending =
          await transaction.findPendingByFuncionarioId(funcionarioId);

        if (pending && pending.expiraEm <= now) {
          await this.expireWithAudit(transaction, pending, requestId, now);
          pending = null;
        }

        if (pending) {
          if (pending.email !== email) {
            throw new CadastroPublicoError("PENDENCIA_EMAIL_CONFLITANTE");
          }

          return this.renew(transaction, pending, now);
        }

        const pendingByEmail = await transaction.findPendingByEmail(email);

        if (pendingByEmail) {
          if (pendingByEmail.expiraEm <= now) {
            await this.expireWithAudit(
              transaction,
              pendingByEmail,
              requestId,
              now,
            );
          } else {
            throw new CadastroPublicoError("PENDENCIA_EMAIL_CONFLITANTE");
          }
        }

        const created = await transaction.createPending({
          funcionarioId,
          email,
          now,
          expiraEm: addHours(now, 24),
        });

        await transaction.createAudit({
          cadastroPendenteId: created.id,
          acao: "CRIACAO",
          requestId,
          versaoEntidade: created.versao,
          dadosNovos: {
            status: created.status,
            funcionario_id: created.funcionarioId,
            expira_em: created.expiraEm.toISOString(),
          },
          camposAlterados: ["status", "funcionario_id", "expira_em"],
        });

        return {
          cadastroPendenteId: created.id,
          versao: created.versao,
          acao: "CRIAR_USUARIO_AUTH",
        };
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new CadastroPublicoError("PENDENCIA_EMAIL_CONFLITANTE");
      }

      throw error;
    }
  }

  async compensarReenvio(input: CompensarReenvioInput): Promise<boolean> {
    const cadastroPendenteId = validateUuid(input.cadastroPendenteId);

    return this.repository.withTransaction(async (transaction) => {
      await transaction.acquireAdvisoryLocks([
        `cadastro-publico:pendencia:${cadastroPendenteId}`,
      ]);

      const now = await transaction.getDatabaseNow();
      const restored = await transaction.restoreRenewal({
        cadastroPendenteId,
        versao: input.versao,
        reservaAnterior: input.reservaAnterior,
        now,
      });

      return restored !== null;
    });
  }

  private async renew(
    transaction: CadastroPublicoTransaction,
    pending: CadastroPendenteRecord,
    now: Date,
  ): Promise<GerenciarPendenciaOutput> {
    const previousWindowStart = pending.janelaReenviosIniciadaEm;
    const windowExpired =
      !previousWindowStart || addHours(previousWindowStart, 24) <= now;
    const reenviosNaJanela = windowExpired ? 1 : pending.reenviosNaJanela + 1;

    if (!windowExpired && pending.reenviosNaJanela >= 3) {
      throw new CadastroPublicoError("LIMITE_REENVIOS_ATINGIDO");
    }

    const renewed = await transaction.renewPending({
      cadastroPendenteId: pending.id,
      versao: pending.versao,
      expiraEm: addHours(now, 24),
      reenviosNaJanela,
      janelaReenviosIniciadaEm: windowExpired ? now : previousWindowStart,
      ultimoReenvioEm: now,
      now,
    });

    if (!renewed) {
      throw new CadastroPublicoError("VERSAO_CONFLITANTE");
    }

    return {
      cadastroPendenteId: renewed.id,
      versao: renewed.versao,
      acao: "REENVIAR_CONFIRMAR_EMAIL",
      reservaAnterior: {
        expiraEm: pending.expiraEm,
        reenviosNaJanela: pending.reenviosNaJanela,
        janelaReenviosIniciadaEm: pending.janelaReenviosIniciadaEm,
        ultimoReenvioEm: pending.ultimoReenvioEm,
      },
    };
  }

  private async expireWithAudit(
    transaction: CadastroPublicoTransaction,
    pending: CadastroPendenteRecord,
    requestId: string,
    now: Date,
  ): Promise<void> {
    const expired = await transaction.expirePending({
      cadastroPendenteId: pending.id,
      versao: pending.versao,
      now,
    });

    if (!expired) {
      throw new CadastroPublicoError("VERSAO_CONFLITANTE");
    }

    await transaction.createAudit({
      cadastroPendenteId: expired.id,
      acao: "ALTERACAO_STATUS",
      requestId,
      versaoEntidade: expired.versao,
      dadosAnteriores: {
        status: StatusCadastroPendente.PENDENTE,
      },
      dadosNovos: {
        status: StatusCadastroPendente.EXPIRADO,
        expirado_em: now.toISOString(),
      },
      camposAlterados: ["status", "expirado_em"],
    });
  }
}
