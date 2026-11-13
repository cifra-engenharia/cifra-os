import "server-only";
import {
  Prisma,
  type PrismaClient,
  type StatusUsuario,
} from "@/generated/prisma/client";

export type DashboardQuery = {
  usuarios: boolean;
  pendencias: boolean;
  auditoria: boolean;
  inicio: Date;
  fim: Date;
};
export type DashboardSnapshot = {
  usuarios?: {
    total: number;
    porStatus: Record<StatusUsuario, number>;
    aguardando: Array<{
      id: string;
      email: string;
      funcionario: { nome: string } | null;
      createdAt: Date;
    }>;
  };
  pendencias?: {
    abertas: number;
    emAnalise: number;
    criticas: number;
    recentes: Array<{
      id: string;
      modulo: string;
      descricao: string;
      status: string;
      createdAt: Date;
    }>;
  };
  auditoria?: {
    total: number;
    alta: number;
    eventos: Array<{
      id: string;
      entidade: string;
      acao: string;
      resumo: string | null;
      createdAt: Date;
    }>;
  };
};
export interface DashboardRepository {
  read(query: DashboardQuery): Promise<DashboardSnapshot>;
}

export class PrismaDashboardRepository implements DashboardRepository {
  constructor(private readonly prisma: Pick<PrismaClient, "$transaction">) {}

  read(query: DashboardQuery): Promise<DashboardSnapshot> {
    return this.prisma.$transaction(
      async (tx) => {
        const result: DashboardSnapshot = {};
        if (query.usuarios) {
          const groups = await tx.usuario.groupBy({
            by: ["status"],
            _count: { _all: true },
          });
          const porStatus: Record<StatusUsuario, number> = {
            ATIVO: 0,
            INATIVO: 0,
            AGUARDANDO_ACESSO: 0,
          };
          for (const group of groups)
            porStatus[group.status] = group._count._all;
          result.usuarios = {
            total: Object.values(porStatus).reduce(
              (sum, count) => sum + count,
              0,
            ),
            porStatus,
            aguardando: await tx.usuario.findMany({
              where: { status: "AGUARDANDO_ACESSO" },
              select: {
                id: true,
                email: true,
                funcionario: { select: { nome: true } },
                createdAt: true,
              },
              take: 5,
              orderBy: [{ createdAt: "asc" }, { id: "asc" }],
            }),
          };
        }
        if (query.pendencias) {
          const where: Prisma.PendenciaAdministrativaWhereInput = {
            status: { in: ["ABERTA", "EM_ANALISE"] },
          };
          const groups = await tx.pendenciaAdministrativa.groupBy({
            by: ["status", "prioridade"],
            where,
            _count: { _all: true },
          });
          result.pendencias = {
            abertas: groups
              .filter((g) => g.status === "ABERTA")
              .reduce((sum, g) => sum + g._count._all, 0),
            emAnalise: groups
              .filter((g) => g.status === "EM_ANALISE")
              .reduce((sum, g) => sum + g._count._all, 0),
            criticas: groups
              .filter((g) => g.prioridade === "CRITICA")
              .reduce((sum, g) => sum + g._count._all, 0),
            recentes: await tx.pendenciaAdministrativa.findMany({
              where: { ...where, prioridade: "CRITICA" },
              select: {
                id: true,
                modulo: true,
                descricao: true,
                status: true,
                createdAt: true,
              },
              take: 5,
              orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            }),
          };
        }
        if (query.auditoria) {
          const where: Prisma.AuditoriaWhereInput = {
            modulo: "ADMIN",
            createdAt: { gte: query.inicio, lt: query.fim },
          };
          const groups = await tx.auditoria.groupBy({
            by: ["criticidade"],
            where,
            _count: { _all: true },
          });
          result.auditoria = {
            total: groups.reduce((sum, g) => sum + g._count._all, 0),
            alta:
              groups.find((g) => g.criticidade === "ALTA")?._count._all ?? 0,
            eventos: await tx.auditoria.findMany({
              where: { ...where, criticidade: "ALTA" },
              select: {
                id: true,
                entidade: true,
                acao: true,
                resumo: true,
                createdAt: true,
              },
              take: 5,
              orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            }),
          };
        }
        return result;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }
}
