import type { PrismaClient } from "@/generated/prisma/client";
import { writeAdminAudit } from "@/core/audit/admin-audit";
import { acquirePerfisLock } from "../perfis/perfis-lock";
import type { TemporaryPasswordTransaction } from "@/modules/auth/senha-temporaria/temporary-password.repository";
import { PrismaTemporaryPasswordTransaction } from "@/modules/auth/senha-temporaria/temporary-password.repository";

export type CriarUsuarioInput = {
  authUserId: string;
  funcionarioId: string;
  email: string;
  telefoneFuncional?: string | null;
  perfilId: string | null;
  status: "ATIVO" | "AGUARDANDO_ACESSO";
  actorId: string;
  requestId: string;
};

export interface CriarUsuarioRepository {
  check(input: {
    funcionarioId: string;
    email: string;
    perfilId: string | null;
  }): Promise<{
    funcionarioExists: boolean;
    linked: boolean;
    emailExists: boolean;
    profileActive: boolean;
  }>;
  transaction<T>(
    operation: (tx: {
      createUser(
        input: CriarUsuarioInput,
      ): Promise<{ id: string; status: string }>;
      temporaryPassword: TemporaryPasswordTransaction;
    }) => Promise<T>,
  ): Promise<T>;
  auditCompensationFailure(input: {
    requestId: string;
    authUserId: string;
  }): Promise<void>;
}

export interface CriarUsuarioAuthGateway {
  create(input: {
    email: string;
    funcionarioId: string;
    internalPassword: string;
  }): Promise<string>;
  remove(authUserId: string): Promise<void>;
}

export class PrismaCriarUsuarioRepository implements CriarUsuarioRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async check(input: {
    funcionarioId: string;
    email: string;
    perfilId: string | null;
  }) {
    const [funcionario, linked, emailUser, profile] = await Promise.all([
      this.prisma.funcionario.findUnique({
        where: { id: input.funcionarioId },
        select: { id: true },
      }),
      this.prisma.usuario.findUnique({
        where: { funcionarioId: input.funcionarioId },
        select: { id: true },
      }),
      this.prisma.usuario.findFirst({
        where: { email: { equals: input.email, mode: "insensitive" } },
        select: { id: true },
      }),
      input.perfilId
        ? this.prisma.perfil.findUnique({
            where: { id: input.perfilId },
            select: { ativo: true },
          })
        : Promise.resolve(null),
    ]);
    return {
      funcionarioExists: !!funcionario,
      linked: !!linked,
      emailExists: !!emailUser,
      profileActive: !!profile?.ativo,
    };
  }

  transaction<T>(
    operation: (tx: {
      createUser(
        input: CriarUsuarioInput,
      ): Promise<{ id: string; status: string }>;
      temporaryPassword: TemporaryPasswordTransaction;
    }) => Promise<T>,
  ): Promise<T> {
    return this.prisma.$transaction(
      (tx) =>
        operation({
          temporaryPassword: new PrismaTemporaryPasswordTransaction(tx),
          createUser: async (input) => {
            if (input.perfilId) await acquirePerfisLock(tx);
            // Repeat mutable checks inside the transaction; database unique constraints
            // remain the final guard against concurrent creations.
            const profile = input.perfilId
              ? await tx.perfil.findUnique({
                  where: { id: input.perfilId },
                  select: { ativo: true },
                })
              : null;
            if (input.perfilId && !profile?.ativo)
              throw new Error("PROFILE_CHANGED");
            const user = await tx.usuario.create({
              data: {
                authUserId: input.authUserId,
                funcionarioId: input.funcionarioId,
                email: input.email,
                telefoneFuncional: input.telefoneFuncional ?? null,
                tipoUsuario: "REGULAR",
                status: input.status,
                ...(input.perfilId
                  ? { perfis: { create: { perfilId: input.perfilId } } }
                  : {}),
              },
              select: { id: true, status: true },
            });
            await writeAdminAudit(tx, {
              entity: "USUARIO",
              entityId: user.id,
              action: "CRIACAO_MANUAL",
              actorId: input.actorId,
              requestId: input.requestId,
              version: 1,
              after: {
                funcionarioId: input.funcionarioId,
                perfilId: input.perfilId,
                status: input.status,
                tipoUsuario: "REGULAR",
                ...(input.telefoneFuncional
                  ? { telefoneFuncionalDefinido: true }
                  : {}),
              },
              changedFields: [
                "funcionarioId",
                "perfilId",
                "status",
                "tipoUsuario",
                ...(input.telefoneFuncional
                  ? ["telefoneFuncionalDefinido"]
                  : []),
              ],
            });
            return user;
          },
        }),
      { timeout: 15_000 },
    );
  }

  async auditCompensationFailure(input: {
    requestId: string;
    authUserId: string;
  }) {
    await this.prisma.auditoria.create({
      data: {
        modulo: "CORE",
        entidade: "CRIACAO_MANUAL_AUTH",
        entidadeId: input.authUserId,
        acao: "COMPENSACAO_AUTH_FALHOU",
        resumo: "Criação manual: falha na compensação do Auth.",
        requestId: input.requestId,
        criticidade: "ALTA",
        dadosNovos: { codigo: "AUTH_ORFAO_APOS_FALHA_LOCAL" },
        camposAlterados: ["codigo"],
      },
    });
  }
}
