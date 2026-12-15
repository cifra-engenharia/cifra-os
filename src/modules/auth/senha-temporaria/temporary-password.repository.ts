import { superarTroca } from "@/modules/perfil/senha.repository";
import {
  Prisma,
  type PrismaClient,
  type TipoRedefinicaoSenha,
} from "@/generated/prisma/client";
import { randomUUID } from "node:crypto";
import {
  writeAdminAudit,
  type AdminAuditInput,
} from "@/core/audit/admin-audit";

type CredentialAuditState = {
  status: "ATIVA" | "USADA" | "EXPIRADA" | "INVALIDADA";
  tentativasFalhas?: number;
  motivo?: string;
  expiraEm?: string;
};

type CredentialAuditInput = {
  credentialId: string;
  actorId?: string;
  action: AdminAuditInput["action"];
  targetId: string;
  at: Date;
  failedAttempts?: number;
  requestId: string;
  before?: CredentialAuditState;
  after: CredentialAuditState;
};

export type TemporaryCredential = {
  id: string;
  usuarioAlvoId: string;
  authUserId: string;
  email: string;
  status: "ATIVA" | "USADA" | "EXPIRADA" | "INVALIDADA";
  senhaHmac: string | null;
  expiraEm: Date;
  tentativasFalhas: number;
};

export interface TemporaryPasswordTransaction {
  lock(key: string): Promise<void>;
  findUserById(id: string): Promise<{
    id: string;
    authUserId: string;
    email: string;
    status: string;
    tipoUsuario: string;
  } | null>;
  findActiveByEmail(email: string): Promise<TemporaryCredential | null>;
  invalidateActive(userId: string, at: Date): Promise<string[]>;
  create(input: {
    userId: string;
    actorId: string;
    type: TipoRedefinicaoSenha;
    hmac: string;
    expiresAt: Date;
  }): Promise<string>;
  setMandatoryChange(userId: string, mandatory: boolean): Promise<void>;
  revokeSessions(userId: string): Promise<void>;
  updateCredential(
    id: string,
    data: {
      status?: "USADA" | "EXPIRADA" | "INVALIDADA";
      failedAttempts?: number;
      at?: Date;
    },
  ): Promise<void>;
  countRecentAttempts(
    ipHmac: string,
    identityHmac: string,
    since: Date,
  ): Promise<{ ip: number; identity: number }>;
  recordAttempt(ipHmac: string, identityHmac: string): Promise<void>;
  audit(input: CredentialAuditInput): Promise<void>;
}

export interface TemporaryPasswordRepository {
  transaction<T>(
    operation: (tx: TemporaryPasswordTransaction) => Promise<T>,
  ): Promise<T>;
  clearMandatoryChange(
    userId: string,
    sessionId: string,
    requestId?: string,
  ): Promise<void>;
}

export class PrismaTemporaryPasswordTransaction implements TemporaryPasswordTransaction {
  constructor(private readonly tx: Prisma.TransactionClient) {}

  async lock(key: string): Promise<void> {
    if (key === "admin.transfer") {
      await this.tx
        .$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended('admin.transfer', 0))`;
      return;
    }
    await this.tx
      .$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`temporary-password:${key}`}, 0))::text AS acquired`;
  }

  findUserById(id: string) {
    return this.tx.usuario.findUnique({
      where: { id },
      select: {
        id: true,
        authUserId: true,
        email: true,
        status: true,
        tipoUsuario: true,
      },
    });
  }

  async findActiveByEmail(email: string): Promise<TemporaryCredential | null> {
    const user = await this.tx.usuario.findUnique({
      where: { email },
      select: { id: true, authUserId: true, email: true },
    });
    if (!user) return null;
    const record = await this.tx.redefinicaoSenha.findFirst({
      where: { usuarioAlvoId: user.id, status: "ATIVA" },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        usuarioAlvoId: true,
        status: true,
        senhaHmac: true,
        expiraEm: true,
        tentativasFalhas: true,
      },
    });
    return record
      ? { ...record, authUserId: user.authUserId, email: user.email }
      : null;
  }

  async invalidateActive(userId: string, at: Date): Promise<string[]> {
    const active = await this.tx.redefinicaoSenha.findMany({
      where: { usuarioAlvoId: userId, status: "ATIVA" },
      select: { id: true },
    });
    await this.tx.redefinicaoSenha.updateMany({
      where: { usuarioAlvoId: userId, status: "ATIVA" },
      data: { status: "INVALIDADA", invalidadaEm: at, senhaHmac: null },
    });
    return active.map((record) => record.id);
  }

  async create(input: {
    userId: string;
    actorId: string;
    type: TipoRedefinicaoSenha;
    hmac: string;
    expiresAt: Date;
  }): Promise<string> {
    const created = await this.tx.redefinicaoSenha.create({
      data: {
        usuarioAlvoId: input.userId,
        criadoPorUsuarioId: input.actorId,
        tipo: input.type,
        senhaHmac: input.hmac,
        expiraEm: input.expiresAt,
      },
      select: { id: true },
    });
    return created.id;
  }

  async setMandatoryChange(userId: string, mandatory: boolean): Promise<void> {
    await this.tx.usuario.update({
      where: { id: userId },
      data: { trocaSenhaObrigatoria: mandatory },
    });
  }

  async revokeSessions(userId: string): Promise<void> {
    await this.tx.sessaoAplicacao.deleteMany({ where: { usuarioId: userId } });
  }

  async updateCredential(
    id: string,
    data: {
      status?: "USADA" | "EXPIRADA" | "INVALIDADA";
      failedAttempts?: number;
      at?: Date;
    },
  ): Promise<void> {
    const updated = await this.tx.redefinicaoSenha.updateMany({
      where: { id, status: "ATIVA" },
      data: {
        ...(data.status ? { status: data.status, senhaHmac: null } : {}),
        ...(data.failedAttempts === undefined
          ? {}
          : { tentativasFalhas: data.failedAttempts }),
        ...(data.status === "USADA" ? { usadaEm: data.at } : {}),
        ...(data.status === "INVALIDADA" ? { invalidadaEm: data.at } : {}),
      },
    });
    if (updated.count !== 1)
      throw new Error("Credencial temporária alterada concorrentemente.");
  }

  async countRecentAttempts(ipHmac: string, identityHmac: string, since: Date) {
    const [ip, identity] = await Promise.all([
      this.tx.tentativaSenhaTemporaria.count({
        where: { ipHmac, createdAt: { gte: since } },
      }),
      this.tx.tentativaSenhaTemporaria.count({
        where: { identidadeHmac: identityHmac, createdAt: { gte: since } },
      }),
    ]);
    return { ip, identity };
  }

  async recordAttempt(ipHmac: string, identityHmac: string): Promise<void> {
    await this.tx.tentativaSenhaTemporaria.create({
      data: { ipHmac, identidadeHmac: identityHmac },
    });
  }

  async audit(input: CredentialAuditInput): Promise<void> {
    await writeAdminAudit(this.tx, {
      entity: "REDEFINICAO_SENHA",
      entityId: input.credentialId,
      action: input.action,
      actorId: input.actorId ?? null,
      requestId: input.requestId,
      severity: "ALTA",
      at: input.at,
      before: input.before,
      after: {
        ...input.after,
        usuarioAlvoId: input.targetId,
        ocorridoEm: input.at.toISOString(),
        ...(input.failedAttempts === undefined
          ? {}
          : { tentativasFalhas: input.failedAttempts }),
      },
      changedFields: [
        "status",
        ...(input.failedAttempts === undefined ? [] : ["tentativasFalhas"]),
      ],
    });
  }
}

export class PrismaTemporaryPasswordRepository implements TemporaryPasswordRepository {
  constructor(private readonly prisma: PrismaClient) {}

  transaction<T>(
    operation: (tx: TemporaryPasswordTransaction) => Promise<T>,
  ): Promise<T> {
    return this.prisma.$transaction(
      (tx) => operation(new PrismaTemporaryPasswordTransaction(tx)),
      { timeout: 15_000 },
    );
  }

  async clearMandatoryChange(
    userId: string,
    sessionId: string,
    requestId = randomUUID(),
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      // The deferred last-Admin guard takes admin.transfer on UPDATE. Always
      // acquire it first so a password change cannot deadlock with recovery.
      const credentials = new PrismaTemporaryPasswordTransaction(tx);
      await credentials.lock("admin.transfer");
      await credentials.lock(`user:${userId}`);
      const session = await tx.sessaoAplicacao.findUnique({
        where: { sessionId },
        select: { usuarioId: true },
      });
      if (session?.usuarioId !== userId) {
        throw new Error("Sessão revogada.");
      }
      const active = await tx.redefinicaoSenha.findMany({
        where: { usuarioAlvoId: userId, status: "ATIVA" },
        select: { id: true },
      });
      const at = new Date();
      await tx.redefinicaoSenha.updateMany({
        where: { usuarioAlvoId: userId, status: "ATIVA" },
        data: {
          status: "INVALIDADA",
          invalidadaEm: at,
          senhaHmac: null,
        },
      });
      for (const record of active) {
        await new PrismaTemporaryPasswordTransaction(tx).audit({
          credentialId: record.id,
          action: "INVALIDACAO",
          actorId: userId,
          targetId: userId,
          at,
          requestId,
          before: { status: "ATIVA" },
          after: { status: "INVALIDADA" },
        });
      }
      const updated = await tx.usuario.updateMany({
        where: { id: userId, trocaSenhaObrigatoria: true },
        data: { trocaSenhaObrigatoria: false },
      });
      if (updated.count !== 1) throw new Error("Troca de senha não exigida.");
      await superarTroca(tx, userId);
      await writeAdminAudit(tx, {
        entity: "USUARIO",
        entityId: userId,
        action: "TROCA_SENHA_OBRIGATORIA",
        actorId: userId,
        requestId,
        at,
        severity: "ALTA",
        before: { trocaSenhaObrigatoria: true },
        after: { trocaSenhaObrigatoria: false },
        changedFields: ["trocaSenhaObrigatoria"],
      });
    });
  }
}
