import { Prisma, StatusUsuario, TipoUsuario } from "@/generated/prisma/client";
import { createAdminLogger } from "@/modules/admin/logging";

import { InconsistenciaVinculoAuthError } from "../domain/errors";
import type {
  BootstrapUsuarioLocalInput,
  BootstrapUsuarioLocalOutput,
  UsuarioLocalRecord,
} from "../domain/types";
import type {
  CadastroPublicoRepository,
  CadastroPublicoTransaction,
} from "../repositories/cadastro-publico.repository";
import { ConfirmarCadastroPendenteService } from "./confirmar-cadastro-pendente.service";

type ResultadoBootstrapTransacional = {
  status: "CONCLUIDO";
  eventoId?: string | null;
  output: BootstrapUsuarioLocalOutput;
};

function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

function isSameUser(
  left: UsuarioLocalRecord | null,
  right: UsuarioLocalRecord | null,
): boolean {
  return left !== null && right !== null && left.id === right.id;
}

export class BootstrapUsuarioLocalService {
  private readonly confirmationService: ConfirmarCadastroPendenteService;

  constructor(
    private readonly repository: CadastroPublicoRepository,
    private readonly habilitarPerfilBasico = false,
    private readonly agendarEnvio?: (eventoId: string) => void,
  ) {
    this.confirmationService = new ConfirmarCadastroPendenteService(repository);
  }

  async execute(
    input: BootstrapUsuarioLocalInput,
  ): Promise<BootstrapUsuarioLocalOutput> {
    const identity = this.confirmationService.validateInput(input);

    try {
      const result = await this.repository.withTransaction(
        async (transaction) => {
          await this.confirmationService.acquireLocks(transaction, identity);
          // A pendência histórica registra o cadastro original, não o vínculo atual.
          if (input.vinculoAdministrado) {
            return this.bootstrapInTransaction(transaction, identity, false);
          }

          const confirmation =
            await this.confirmationService.executeInTransaction(
              transaction,
              identity,
            );

          if (confirmation.status === "INCONSISTENTE") {
            if (
              confirmation.codigo === "PENDENCIA_NAO_ENCONTRADA" &&
              identity.funcionarioId !== null
            ) {
              const funcionario = await transaction.findFuncionarioById(
                identity.funcionarioId,
              );
              if (!funcionario?.possuiVinculoAtivo) {
                throw new InconsistenciaVinculoAuthError("FUNCIONARIO_INATIVO");
              }
              // Manual accounts already exist locally and have no public registration.
              return this.bootstrapInTransaction(transaction, identity, false);
            }
            return confirmation;
          }

          return this.bootstrapInTransaction(
            transaction,
            { ...identity, sessaoConfirmada: input.sessaoConfirmada },
            true,
            confirmation.ufLotacao,
            confirmation.nome,
          );
        },
      );

      if (result.status === "INCONSISTENTE") {
        throw new InconsistenciaVinculoAuthError(result.codigo);
      }

      if (result.eventoId) {
        // Only after commit. A scheduling failure must not invalidate the account.
        try {
          this.agendarEnvio?.(result.eventoId);
        } catch {
          createAdminLogger("notificacoes.cadastro", result.eventoId).log(
            "ERROR",
            "failed",
          );
        }
      }
      return result.output;
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new InconsistenciaVinculoAuthError("USUARIO_LOCAL_CONFLITANTE");
      }

      throw error;
    }
  }

  private async bootstrapInTransaction(
    transaction: CadastroPublicoTransaction,
    input: BootstrapUsuarioLocalInput,
    allowCreation = true,
    ufLotacao: string | null = null,
    nome: string | null = null,
  ): Promise<ResultadoBootstrapTransacional> {
    const [byAuthUser, byFuncionario] = await Promise.all([
      transaction.findLocalUserByAuthUserId(input.authUserId),
      input.funcionarioId === null
        ? null
        : transaction.findLocalUserByFuncionarioId(input.funcionarioId),
    ]);

    if (byAuthUser || byFuncionario) {
      if (
        (input.funcionarioId !== null &&
          !isSameUser(byAuthUser, byFuncionario)) ||
        byAuthUser?.authUserId !== input.authUserId ||
        byAuthUser.funcionarioId !== input.funcionarioId ||
        byAuthUser.email !== input.email ||
        byAuthUser.tipoUsuario !== TipoUsuario.REGULAR
      ) {
        throw new InconsistenciaVinculoAuthError("USUARIO_LOCAL_CONFLITANTE");
      }

      if (byAuthUser.status === StatusUsuario.INATIVO) {
        return {
          status: "CONCLUIDO",
          output: {
            usuarioId: byAuthUser.id,
            status: StatusUsuario.INATIVO,
            criado: false,
          },
        };
      }

      return this.reconcileExistingUser(transaction, byAuthUser, input);
    }

    if (!allowCreation) {
      throw new InconsistenciaVinculoAuthError("PENDENCIA_NAO_ENCONTRADA");
    }

    const perfilId =
      this.habilitarPerfilBasico && input.funcionarioId === null
        ? await transaction.findBasicPortalsProfileId()
        : null;
    const status = perfilId
      ? StatusUsuario.ATIVO
      : StatusUsuario.AGUARDANDO_ACESSO;
    const now = await transaction.getDatabaseNow();
    const created = await transaction.createLocalUser({
      authUserId: input.authUserId,
      funcionarioId: input.funcionarioId,
      ...(nome && { nome }),
      ...(ufLotacao && { ufLotacao }),
      email: input.email,
      status,
      ...(perfilId && { perfilId }),
      ...(perfilId &&
        input.cadastroPendenteId &&
        input.sessaoConfirmada && { sessaoConfirmada: input.sessaoConfirmada }),
      now,
    });

    await transaction.createUserAudit({
      usuarioId: created.id,
      acao: "CRIACAO",
      requestId: input.requestId,
      versaoEntidade: created.versao,
      dadosNovos: {
        tipo_usuario: TipoUsuario.REGULAR,
        status: created.status,
        ...(nome && { nomeDefinido: true }),
        ...(ufLotacao && { uf_lotacao: ufLotacao }),
        ...(perfilId && { perfilIds: [perfilId] }),
      },
      camposAlterados: [
        "tipo_usuario",
        "status",
        ...(nome ? ["nomeDefinido"] : []),
        ...(ufLotacao ? ["uf_lotacao"] : []),
        ...(perfilId ? ["perfilIds"] : []),
      ],
    });

    const eventoId = await transaction.notificarCadastro(
      created.id,
      input.requestId,
      now,
    );
    return {
      status: "CONCLUIDO",
      eventoId,
      output: {
        usuarioId: created.id,
        status: created.status,
        criado: true,
      },
    };
  }

  private async reconcileExistingUser(
    transaction: CadastroPublicoTransaction,
    user: UsuarioLocalRecord,
    input: BootstrapUsuarioLocalInput,
  ): Promise<ResultadoBootstrapTransacional> {
    const activeProfiles = await transaction.countActiveProfiles(user.id);
    const expectedStatus =
      activeProfiles > 0
        ? StatusUsuario.ATIVO
        : StatusUsuario.AGUARDANDO_ACESSO;

    if (user.status === expectedStatus) {
      return {
        status: "CONCLUIDO",
        output: {
          usuarioId: user.id,
          status: user.status,
          criado: false,
        },
      };
    }

    const now = await transaction.getDatabaseNow();
    const updated = await transaction.updateLocalUserStatus({
      usuarioId: user.id,
      versao: user.versao,
      status: expectedStatus,
      now,
    });

    if (!updated) {
      throw new InconsistenciaVinculoAuthError("USUARIO_LOCAL_CONFLITANTE");
    }

    await transaction.createUserAudit({
      usuarioId: updated.id,
      acao: "ALTERACAO_STATUS",
      requestId: input.requestId,
      versaoEntidade: updated.versao,
      dadosAnteriores: { status: user.status },
      dadosNovos: { status: updated.status },
      camposAlterados: ["status"],
    });

    return {
      status: "CONCLUIDO",
      output: {
        usuarioId: updated.id,
        status: updated.status,
        criado: false,
      },
    };
  }
}
