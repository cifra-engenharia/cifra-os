import "server-only";

import {
  Prisma,
  type PrismaClient,
  type Notificacao,
} from "@/generated/prisma/client";
import { writeAdminAudit } from "@/core/audit/admin-audit";
import type { NotificacaoListInput } from "./notificacoes.schemas";

export type NotificacaoRecord = Notificacao;
type CreateInput = Pick<
  Notificacao,
  "destinatarioId" | "titulo" | "conteudo" | "criticidade"
>;
type Changes = Pick<Notificacao, "status" | "lidaEm" | "arquivadaEm">;
type Mutation = {
  before: Notificacao | null;
  after: Notificacao;
  actorId: string | null;
  requestId: string;
};
type ListInput = NotificacaoListInput & {
  destinatarioId: string;
  pageSize: number;
};
export interface NotificacaoTransaction {
  create(input: CreateInput): Promise<Notificacao>;
  findForUpdate(
    id: string,
    destinatarioId: string,
  ): Promise<Notificacao | null>;
  update(
    id: string,
    destinatarioId: string,
    changes: Changes,
  ): Promise<Notificacao>;
  audit(input: Mutation): Promise<void>;
}
export interface NotificacaoRepository {
  list(input: ListInput): Promise<{ items: Notificacao[]; total: number }>;
  countNew(destinatarioId: string): Promise<number>;
  withTransaction<T>(
    operation: (tx: NotificacaoTransaction) => Promise<T>,
  ): Promise<T>;
}
function snapshot(record: Notificacao) {
  return {
    usuarioId: record.destinatarioId,
    status: record.status,
    criticidade: record.criticidade,
    lidaEm: record.lidaEm?.toISOString() ?? null,
    arquivadaEm: record.arquivadaEm?.toISOString() ?? null,
  };
}
export class PrismaNotificacaoTransaction implements NotificacaoTransaction {
  constructor(private readonly tx: Prisma.TransactionClient) {}
  create(data: CreateInput) {
    return this.tx.notificacao.create({ data });
  }
  async findForUpdate(id: string, destinatarioId: string) {
    // Scope before locking: a caller cannot inspect or lock another user's inbox.
    await this.tx
      .$queryRaw`SELECT id FROM notificacoes WHERE id = ${id}::uuid AND destinatario_id = ${destinatarioId}::uuid FOR UPDATE`;
    return this.tx.notificacao.findFirst({ where: { id, destinatarioId } });
  }
  update(id: string, destinatarioId: string, data: Changes) {
    return this.tx.notificacao.update({ where: { id, destinatarioId }, data });
  }
  audit(input: Mutation) {
    const before = input.before ? snapshot(input.before) : null;
    const after = snapshot(input.after);
    return writeAdminAudit(this.tx, {
      entity: "NOTIFICACAO",
      entityId: input.after.id,
      action: input.before ? "ALTERACAO_STATUS" : "CRIACAO",
      actorId: input.actorId,
      requestId: input.requestId,
      before,
      after,
      changedFields: before
        ? (Object.keys(after) as Array<keyof typeof after>).filter(
            (key) => before[key] !== after[key],
          )
        : ["usuarioId", "status", "criticidade"],
      severity: input.after.criticidade,
    });
  }
}
export class PrismaNotificacaoRepository implements NotificacaoRepository {
  constructor(private readonly prisma: PrismaClient) {}
  async list(input: ListInput) {
    const where = {
      destinatarioId: input.destinatarioId,
      status: input.status,
    };
    return this.prisma.$transaction(
      async (tx) => {
        const total = await tx.notificacao.count({ where });
        const pagina = Math.min(
          input.pagina,
          Math.max(1, Math.ceil(total / input.pageSize)),
        );
        const items = await tx.notificacao.findMany({
          where,
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          skip: (pagina - 1) * input.pageSize,
          take: input.pageSize,
        });
        return { items, total };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }
  countNew(destinatarioId: string) {
    return this.prisma.notificacao.count({
      where: { destinatarioId, status: "NOVA" },
    });
  }
  withTransaction<T>(operation: (tx: NotificacaoTransaction) => Promise<T>) {
    return this.prisma.$transaction((tx) =>
      operation(new PrismaNotificacaoTransaction(tx)),
    );
  }
}
