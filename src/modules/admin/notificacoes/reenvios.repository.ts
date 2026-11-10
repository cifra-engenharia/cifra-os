import "server-only";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { writeAdminAudit } from "@/core/audit/admin-audit";
import type {
  ReenvioRepository,
  ReenvioTransaction,
} from "./reenvios.contracts";
import type { EntregaFilters } from "./reenvios.schemas";

const select = {
  id: true,
  status: true,
  resultado: true,
  tentativas: true,
  tentativasManuais: true,
  maxTentativas: true,
  pendenciaId: true,
  createdAt: true,
  destinatario: {
    select: { email: true, canal: true, evento: { select: { tipo: true } } },
  },
} satisfies Prisma.EntregaNotificacaoSelect;
type Row = Prisma.EntregaNotificacaoGetPayload<{ select: typeof select }>;
const present = (item: Row) => ({
  ...item,
  createdAt: item.createdAt.toISOString(),
  destinatario: item.destinatario.email ?? "",
  canal: item.destinatario.canal,
  evento: item.destinatario.evento.tipo,
});
export class PrismaReenvioRepository implements ReenvioRepository {
  constructor(private readonly prisma: PrismaClient) {}
  async list(filters: EntregaFilters) {
    const where: Prisma.EntregaNotificacaoWhereInput = {
      status: filters.status,
      resultado: filters.resultado,
      destinatario: {
        canal: "EMAIL",
        ...(filters.destinatario
          ? {
              email: {
                contains: filters.destinatario,
                mode: "insensitive" as const,
              },
            }
          : {}),
      },
    };
    const [total, items] = await this.prisma.$transaction([
      this.prisma.entregaNotificacao.count({ where }),
      this.prisma.entregaNotificacao.findMany({
        where,
        select,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (filters.pagina - 1) * 20,
        take: 20,
      }),
    ]);
    return {
      items: items.map(present),
      total,
      pagina: filters.pagina,
      totalPages: Math.max(1, Math.ceil(total / 20)),
    };
  }
  async detail(id: string) {
    const item = await this.prisma.entregaNotificacao.findFirst({
      where: { id, destinatario: { canal: "EMAIL" } },
      select: {
        ...select,
        historico: {
          select: {
            numero: true,
            iniciadaEm: true,
            finalizadaEm: true,
            resultado: true,
          },
          orderBy: { numero: "asc" },
        },
        reenvios: { orderBy: { numero: "asc" } },
      },
    });
    if (!item) return null;
    return {
      ...present(item),
      historico: item.historico.map((v) => ({
        ...v,
        iniciadaEm: v.iniciadaEm.toISOString(),
        finalizadaEm: v.finalizadaEm?.toISOString() ?? null,
      })),
      reenvios: item.reenvios.map((v) => ({
        id: v.id,
        entregaId: v.entregaId,
        executorId: v.executorId,
        numero: v.numero,
        conferencia: v.conferencia,
        aceitaRisco: v.aceitaRisco,
        resultado: v.resultado,
        createdAt: v.createdAt.toISOString(),
        finalizadaEm: v.finalizadaEm?.toISOString() ?? null,
      })),
    };
  }
  withEntrega<T>(
    id: string,
    chave: string,
    fn: (tx: ReenvioTransaction) => Promise<T>,
  ) {
    return this.prisma.$transaction(
      async (tx) => {
        // Key lock also serializes reuse of the same UUID against different deliveries.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"reenvio:" + chave}))`;
        await tx.$queryRaw`SELECT id FROM entregas_notificacao WHERE id = ${id}::uuid FOR UPDATE`;
        return fn({
          read: () =>
            tx.entregaNotificacao.findUnique({
              where: { id },
              include: { destinatario: true },
            }),
          existing: (key) =>
            tx.reenvioNotificacao.findUnique({ where: { id: key } }),
          schedule: async (data) => {
            const record = await tx.reenvioNotificacao.create({ data });
            const item = await tx.entregaNotificacao.update({
              where: { id },
              data: { status: "PENDENTE", proximaTentativaEm: new Date() },
              include: { destinatario: true },
            });
            await writeAdminAudit(tx, {
              entity: "REENVIO_NOTIFICACAO",
              entityId: record.id,
              action: "REENVIO",
              actorId: data.executorId,
              requestId: data.requestId,
              after: {
                entregaId: id,
                destinatario: item.destinatario.email,
                canal: "EMAIL",
                numero: data.numero,
                aceitaRisco: data.aceitaRisco,
                conferenciaRegistrada: data.conferencia.length > 0,
                resultado: "AGENDADA",
              },
              changedFields: ["resultado"],
              severity: data.aceitaRisco ? "ALTA" : "NORMAL",
            });
            return record;
          },
        });
      },
      { maxWait: 2000, timeout: 5000 },
    );
  }
}
