import type { PrismaClient } from "@/generated/prisma/client";

const sessionSelect = {
  usuarioId: true,
  usuarioIncorporadoId: true,
  contextoAcesso: true,
} as const;

export class IncorporacaoRepository {
  constructor(
    private readonly prisma: Pick<PrismaClient, "sessaoAplicacao" | "usuario">,
  ) {}

  findSession(sessionId: string) {
    return this.prisma.sessaoAplicacao.findUnique({
      where: { sessionId },
      select: sessionSelect,
    });
  }

  findTarget(id: string) {
    return this.prisma.usuario.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        tipoUsuario: true,
        status: true,
        trocaSenhaObrigatoria: true,
        bloqueioTecnicoEmail: true,
      },
    });
  }

  async change(
    sessionId: string,
    operatorId: string,
    expected: {
      usuarioIncorporadoId: string | null;
      contextoAcesso: string | null;
    },
    next: { usuarioIncorporadoId: string | null; contextoAcesso: string },
  ) {
    const result = await this.prisma.sessaoAplicacao.updateMany({
      where: {
        sessionId,
        usuarioId: operatorId,
        usuarioIncorporadoId: expected.usuarioIncorporadoId,
        contextoAcesso: expected.contextoAcesso,
      },
      data: next,
    });
    return result.count === 1;
  }
}
