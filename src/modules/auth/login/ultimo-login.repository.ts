import "server-only";
import type { PrismaClient } from "@/generated/prisma/client";
import type { UltimoLoginRepository } from "./services/ultimo-login.service";

export class PrismaUltimoLoginRepository implements UltimoLoginRepository {
  constructor(private readonly prisma: Pick<PrismaClient, "usuario">) {}

  async registrar(usuarioId: string, instante: Date): Promise<void> {
    // O UPDATE condicional é atômico: uma gravação atrasada não retrocede a data.
    await this.prisma.usuario.updateMany({
      where: {
        id: usuarioId,
        OR: [{ ultimoLogin: null }, { ultimoLogin: { lt: instante } }],
      },
      data: { ultimoLogin: instante },
    });
  }
}
