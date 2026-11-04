import "server-only";
import { randomUUID } from "node:crypto";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { writeAdminAudit } from "@/core/audit/admin-audit";
import { PendenciaService } from "../pendencias/pendencias.service";
import {
  PrismaPendenciaRepository,
  PrismaPendenciaTransaction,
} from "../pendencias/pendencias.repository";
import {
  AdminTransferError,
  OPEN_TRANSFER,
  type AdminTransfer,
  type AdminTransferRepository,
  type AdminTransferTransaction,
  type CandidateSession,
  type TransferAudit,
} from "./substituicao-admin.contracts";

export class PrismaAdminTransferRepository implements AdminTransferRepository {
  private readonly pendencias: PendenciaService;
  constructor(private readonly prisma: PrismaClient) {
    this.pendencias = new PendenciaService(
      new PrismaPendenciaRepository(prisma),
      async () => {
        throw new Error("Contrato interno.");
      },
    );
  }
  async transaction<T>(
    work: (tx: AdminTransferTransaction) => Promise<T>,
  ): Promise<T> {
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          // All operations, credential consumption and finalization share this
          // short mutex. Provider calls never hold a database transaction open.
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended('admin.transfer', 0))`;
          return work(new PrismaAdminTransferTransaction(tx, this.pendencias));
        },
        { maxWait: 5000, timeout: 15000, isolationLevel: "ReadCommitted" },
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      )
        throw new AdminTransferError("CONFLITO");
      throw error;
    }
  }
}

export class PrismaAdminTransferTransaction implements AdminTransferTransaction {
  constructor(
    private readonly tx: Prisma.TransactionClient,
    private readonly pendencias: PendenciaService,
  ) {}
  async reconciliationPending(id: string) {
    const op = await this.tx.substituicaoAdmin.findUnique({
      where: { id },
      select: { bloqueioReconciliacao: true },
    });
    if (op?.bloqueioReconciliacao) return true;
    return Boolean(
      await this.tx.tentativaReconciliacao.findFirst({
        where: {
          substituicaoId: id,
          OR: [{ resultado: null }, { resultado: "INCERTA" }],
        },
        select: { id: true },
      }),
    );
  }
  async currentAdmin(id: string) {
    await this.tx
      .$queryRaw`SELECT id FROM usuarios WHERE id = ${id}::uuid FOR UPDATE`;
    return Boolean(
      await this.tx.usuario.findFirst({
        where: {
          id,
          tipoUsuario: "ADMIN",
          status: "ATIVO",
          funcionarioId: null,
          bloqueioTecnicoEmail: false,
          trocaSenhaObrigatoria: false,
        },
        select: { id: true },
      }),
    );
  }
  find(id: string) {
    return this.tx.substituicaoAdmin.findUnique({ where: { id } });
  }
  async latest(adminOrigemId: string) {
    const open = await this.tx.substituicaoAdmin.findFirst({
      where: { adminOrigemId, status: { in: [...OPEN_TRANSFER] } },
    });
    return (
      open ??
      this.tx.substituicaoAdmin.findFirst({
        where: { adminOrigemId },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      })
    );
  }
  byEmail(email: string) {
    return this.tx.substituicaoAdmin.findFirst({
      where: { email, status: { in: [...OPEN_TRANSFER] } },
      orderBy: { createdAt: "desc" },
    });
  }
  async emailOccupied(email: string) {
    const [user, pending, emailChange] = await Promise.all([
      this.tx.usuario.findFirst({
        where: { email: { equals: email, mode: "insensitive" } },
        select: { id: true },
      }),
      this.tx.cadastroPendente.findFirst({
        where: {
          email: { equals: email, mode: "insensitive" },
          status: "PENDENTE",
        },
        select: { id: true },
      }),
      this.tx.alteracaoEmailUsuario.findFirst({
        where: {
          emailNovo: email,
          status: { in: ["PREPARADA", "COMPENSANDO", "INCONSISTENTE"] },
        },
        select: { id: true },
      }),
    ]);
    return Boolean(user || pending || emailChange);
  }
  async create(op: AdminTransfer) {
    await this.tx.substituicaoAdmin.create({ data: op });
  }
  async save(op: AdminTransfer) {
    const { id, ...data } = op;
    await this.tx.substituicaoAdmin.update({ where: { id }, data });
  }
  async revokeCandidates(operacaoId: string) {
    await this.tx.sessaoCandidaturaAdmin.deleteMany({ where: { operacaoId } });
  }
  session(sessionId: string) {
    return this.tx.sessaoCandidaturaAdmin.findUnique({ where: { sessionId } });
  }
  async saveSession(session: CandidateSession) {
    await this.tx.sessaoCandidaturaAdmin.upsert({
      where: { sessionId: session.sessionId },
      create: session,
      update: { ultimaAtividadeEm: session.ultimaAtividadeEm },
    });
  }
  async countAttempts(ipHmac: string, identidadeHmac: string, since: Date) {
    for (const key of [`identity:${identidadeHmac}`, `ip:${ipHmac}`].sort()) {
      await this.tx
        .$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`temporary-password:${key}`}, 0))`;
    }
    const [ip, identity] = await Promise.all([
      this.tx.tentativaSenhaTemporaria.count({
        where: { ipHmac, createdAt: { gte: since } },
      }),
      this.tx.tentativaSenhaTemporaria.count({
        where: { identidadeHmac, createdAt: { gte: since } },
      }),
    ]);
    return { ip, identity };
  }
  async recordAttempt(ipHmac: string, identidadeHmac: string, createdAt: Date) {
    await this.tx.tentativaSenhaTemporaria.create({
      data: { ipHmac, identidadeHmac, createdAt },
    });
  }
  async audit(
    op: AdminTransfer,
    action: TransferAudit,
    actorId: string | null,
  ) {
    await writeAdminAudit(this.tx, {
      entity: "SUBSTITUICAO_ADMIN",
      entityId: op.id,
      action,
      actorId,
      requestId: op.requestId,
      version: op.versao,
      severity: "ALTA",
      after: {
        adminOrigemId: op.adminOrigemId,
        email: op.email,
        status: op.status,
        geracao: op.geracao,
        tentativasFalhas: op.tentativasFalhas,
        expiraEm: op.expiraEm.toISOString(),
        sucessorId: op.sucessorId,
        inconsistente: op.inconsistente,
      },
    });
  }
  async critical(op: AdminTransfer) {
    await this.pendencias.registrarOcorrencia(
      {
        modulo: "ADMIN",
        tipo: "INCONSISTENCIA_SUBSTITUICAO_ADMIN",
        origem: "SUBSTITUICAO_ADMIN",
        alvo: op.id,
        eventoId: op.id,
        prioridade: "CRITICA",
        ocorridoEm: op.createdAt,
        descricao:
          "Substituição do Admin exige conferência de Auth e banco. A candidatura permanece sem acesso operacional. Retome a operação na tela Substituir Admin; a pendência não libera a candidatura.",
      },
      { requestId: op.requestId, actorId: op.adminOrigemId },
      new PrismaPendenciaTransaction(this.tx),
    );
  }
  async replace(op: AdminTransfer, now: Date) {
    // A pending email write belongs to the active Admin. Do not strand its
    // idempotency key by transferring authority while the result is uncertain.
    if (
      await this.tx.tentativaReconciliacao.findFirst({
        where: {
          origem: "EMAIL",
          OR: [{ resultado: null }, { resultado: "INCERTA" }],
        },
        select: { id: true },
      })
    )
      throw new AdminTransferError("EM_ANDAMENTO");
    if (
      now >= op.expiraEm ||
      !op.senhaDefinidaEm ||
      op.senhaIncerta ||
      !op.identidadeConfirmada ||
      !op.confirmacaoSessionId ||
      !(await this.currentAdmin(op.adminOrigemId))
    )
      throw new AdminTransferError("CONFLITO");
    const updated = await this.tx.usuario.updateMany({
      where: { id: op.adminOrigemId, tipoUsuario: "ADMIN", status: "ATIVO" },
      data: { status: "INATIVO", versao: { increment: 1 } },
    });
    if (updated.count !== 1) throw new AdminTransferError("CONFLITO");
    const sucessorId = randomUUID();
    await this.tx.usuario.create({
      data: {
        id: sucessorId,
        authUserId: op.authUserId,
        email: op.email,
        tipoUsuario: "ADMIN",
        status: "ATIVO",
        funcionarioId: null,
      },
    });
    await this.tx.sessaoAplicacao.deleteMany({
      where: { usuarioId: op.adminOrigemId },
    });
    return sucessorId;
  }
}
