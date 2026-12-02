import "server-only";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { readRetencaoHistory } from "./retencao.repository";
import type { RetencaoHistory } from "./retencao.service";
import { periodoUtc, type AuditoriaFilters } from "./consulta.schemas";

const select = {
  id: true,
  modulo: true,
  entidade: true,
  entidadeId: true,
  acao: true,
  createdAt: true,
  usuarioId: true,
  usuarioIncorporadoEmail: true,
  requestId: true,
  versaoEntidade: true,
  resumo: true,
  criticidade: true,
  camposAlterados: true,
  dadosAnteriores: true,
  dadosNovos: true,
  usuario: { select: { email: true, funcionario: { select: { nome: true } } } },
} satisfies Prisma.AuditoriaSelect;
type SelectedAuditRecord = Prisma.AuditoriaGetPayload<{ select: typeof select }>;
export type AuditRecord = Omit<SelectedAuditRecord, "usuarioIncorporadoEmail"> & {
  usuarioIncorporadoEmail?: string | null;
};
export type AuditReferences = {
  executores: Array<{ id: string; nome: string }>;
  entidades: string[];
  acoes: string[];
};
export type AuditSnapshot = {
  items: AuditRecord[];
  total: number;
  pagina: number;
  history: RetencaoHistory;
  references: AuditReferences;
};
export interface AuditQueryRepository {
  read(
    filters: AuditoriaFilters,
    mode: "list" | "export" | "detail",
    id?: string,
  ): Promise<AuditSnapshot>;
}
export class PrismaAuditQueryRepository implements AuditQueryRepository {
  constructor(private readonly prisma: Pick<PrismaClient, "$transaction">) {}
  read(
    filters: AuditoriaFilters,
    mode: "list" | "export" | "detail",
    id?: string,
  ) {
    const where: Prisma.AuditoriaWhereInput = {
      modulo: "ADMIN",
      ...(id ? { id } : {}),
      ...(filters.usuarioId
        ? {
            usuarioId:
              filters.usuarioId === "SEM_EXECUTOR" ? null : filters.usuarioId,
          }
        : {}),
      ...(filters.entidade ? { entidade: filters.entidade } : {}),
      ...(filters.acao ? { acao: filters.acao } : {}),
      ...(filters.criticidade ? { criticidade: filters.criticidade } : {}),
      createdAt: periodoUtc(filters),
    };
    return this.prisma.$transaction(
      async (tx) => {
        const total = await tx.auditoria.count({ where });
        const pagina = Math.min(
          filters.pagina,
          Math.max(1, Math.ceil(total / 20)),
        );
        // Never materialize an unbounded export, and never silently truncate it.
        const items =
          mode === "export" && total > 10000
            ? []
            : await tx.auditoria.findMany({
                where,
                select,
                orderBy: [{ createdAt: "desc" }, { id: "desc" }],
                skip: mode === "list" ? (pagina - 1) * 20 : 0,
                take: mode === "list" ? 20 : mode === "detail" ? 1 : 10000,
              });
        const references: AuditReferences = {
          executores: [],
          entidades: [],
          acoes: [],
        };
        if (mode === "list") {
          const [executores, entidades, acoes] = await Promise.all([
            tx.auditoria.findMany({
              where: { modulo: "ADMIN", usuarioId: { not: null } },
              distinct: ["usuarioId"],
              select: { usuarioId: true, usuario: select.usuario },
              orderBy: { usuarioId: "asc" },
            }),
            tx.auditoria.findMany({
              where: { modulo: "ADMIN" },
              distinct: ["entidade"],
              select: { entidade: true },
              orderBy: { entidade: "asc" },
            }),
            tx.auditoria.findMany({
              where: { modulo: "ADMIN" },
              distinct: ["acao"],
              select: { acao: true },
              orderBy: { acao: "asc" },
            }),
          ]);
          references.executores = executores.flatMap((e) =>
            e.usuarioId && e.usuario
              ? [
                  {
                    id: e.usuarioId,
                    nome: e.usuario.funcionario?.nome ?? e.usuario.email,
                  },
                ]
              : [],
          );
          references.entidades = entidades.map((e) => e.entidade);
          references.acoes = acoes.map((e) => e.acao);
        }
        return {
          items,
          total,
          pagina,
          references,
          history: await readRetencaoHistory(tx),
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }
}
