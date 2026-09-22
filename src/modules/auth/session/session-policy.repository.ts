import type { PrismaClient } from "@/generated/prisma/client";

export type ApplicationSessionRecord = {
  sessionId: string;
  usuarioId: string;
  iniciadaEm: Date;
  ultimaAtividadeEm: Date;
  timeoutInatividadeMinutos: number;
  duracaoMaximaHoras: number;
};

export interface SessionPolicyRepository {
  find(sessionId: string): Promise<ApplicationSessionRecord | null>;
  create(input: ApplicationSessionRecord): Promise<ApplicationSessionRecord>;
  touch(sessionId: string, at: Date): Promise<void>;
}

type SessionPolicyPrismaClient = Pick<PrismaClient, "sessaoAplicacao">;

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

  create(input: ApplicationSessionRecord): Promise<ApplicationSessionRecord> {
    return this.prisma.sessaoAplicacao.create({ data: input, select });
  }

  async touch(sessionId: string, at: Date): Promise<void> {
    await this.prisma.sessaoAplicacao.update({
      where: { sessionId },
      data: { ultimaAtividadeEm: at },
      select: { sessionId: true },
    });
  }
}
