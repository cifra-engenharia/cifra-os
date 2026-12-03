import type { PrismaClient } from "@/generated/prisma/client";

export type ApplicationSessionRecord = {
  sessionId: string;
  usuarioId: string;
  iniciadaEm: Date;
  ultimaAtividadeEm: Date;
  timeoutInatividadeMinutos: number;
  duracaoMaximaHoras: number;
};

export type InitialApplicationSession = Omit<
  ApplicationSessionRecord,
  "usuarioId"
>;

export interface SessionPolicyRepository {
  find(sessionId: string): Promise<ApplicationSessionRecord | null>;
  create(
    input: ApplicationSessionRecord,
    expectedEmail?: string,
  ): Promise<ApplicationSessionRecord>;
  touch(sessionId: string, at: Date): Promise<void>;
}

type SessionPolicyPrismaClient = Pick<
  PrismaClient,
  "sessaoAplicacao" | "usuario" | "$transaction"
>;

const select = {
  sessionId: true,
  usuarioId: true,
  iniciadaEm: true,
  ultimaAtividadeEm: true,
  timeoutInatividadeMinutos: true,
  duracaoMaximaHoras: true,
} as const;

export class PrismaSessionPolicyRepository implements SessionPolicyRepository {
  constructor(private readonly prisma: SessionPolicyPrismaClient) {}

  find(sessionId: string): Promise<ApplicationSessionRecord | null> {
    return this.prisma.sessaoAplicacao.findUnique({
      where: { sessionId },
      select,
    });
  }

  create(
    input: ApplicationSessionRecord,
    expectedEmail?: string,
  ): Promise<ApplicationSessionRecord> {
    if (expectedEmail)
      return this.prisma.$transaction(async (tx) => {
        // Serialize a login racing with email completion. A session validated
        // against the previous address must never be created after revocation.
        await tx.$queryRaw`SELECT id FROM usuarios WHERE id = ${input.usuarioId}::uuid FOR SHARE`;
        const user = await tx.usuario.findUnique({
          where: { id: input.usuarioId },
          select: { email: true, bloqueioTecnicoEmail: true, status: true },
        });
        if (
          !user ||
          user.email !== expectedEmail ||
          user.bloqueioTecnicoEmail ||
          user.status === "INATIVO"
        )
          throw new Error("Sessão inválida.");
        return tx.sessaoAplicacao.create({ data: input, select });
      });
    return this.prisma.sessaoAplicacao.create({ data: input, select });
  }

  async revoke(sessionId: string, authUserId: string): Promise<void> {
    await this.prisma.sessaoAplicacao.deleteMany({
      where: { sessionId, usuario: { authUserId } },
    });
  }

  async touch(sessionId: string, at: Date): Promise<void> {
    await this.prisma.sessaoAplicacao.update({
      where: { sessionId },
      data: { ultimaAtividadeEm: at },
      select: { sessionId: true },
    });
  }
}
