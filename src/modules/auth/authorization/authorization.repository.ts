import type { PrismaClient } from "@/generated/prisma/client";

export interface AuthorizationRepository {
  findEffectivePermissionCodes(usuarioId: string): Promise<string[]>;
}

type AuthorizationPrismaClient = Pick<PrismaClient, "perfilPermissao">;

export class PrismaAuthorizationRepository implements AuthorizationRepository {
  constructor(private readonly prisma: AuthorizationPrismaClient) {}

  async findEffectivePermissionCodes(usuarioId: string): Promise<string[]> {
    const permissions = await this.prisma.perfilPermissao.findMany({
      where: {
        perfil: {
          ativo: true,
          usuarios: {
            some: { usuarioId },
          },
        },
      },
      select: {
        permissao: {
          select: { codigo: true },
        },
      },
      distinct: ["permissaoId"],
    });

    return permissions.map(({ permissao }) => permissao.codigo);
  }
}
