import type {
  PrismaClient,
  StatusUsuario,
  TipoUsuario,
} from "@/generated/prisma/client";

export type SessionLocalUser = {
  id: string;
  authUserId: string;
  funcionarioId: string | null;
  email: string;
  tipoUsuario: TipoUsuario;
  status: StatusUsuario;
  trocaSenhaObrigatoria: boolean;
  bloqueioTecnicoEmail: boolean;
};

export interface SessionAccessRepository {
  findByAuthUserId(authUserId: string): Promise<SessionLocalUser | null>;
}

type SessionPrismaClient = Pick<PrismaClient, "usuario">;

export class PrismaSessionAccessRepository implements SessionAccessRepository {
  constructor(private readonly prisma: SessionPrismaClient) {}

  findByAuthUserId(authUserId: string): Promise<SessionLocalUser | null> {
    return this.prisma.usuario.findUnique({
      where: { authUserId },
      select: {
        id: true,
        authUserId: true,
        funcionarioId: true,
        email: true,
        tipoUsuario: true,
        status: true,
        trocaSenhaObrigatoria: true,
        bloqueioTecnicoEmail: true,
      },
    });
  }
}
