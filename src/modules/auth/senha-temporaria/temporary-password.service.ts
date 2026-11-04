import type { TipoRedefinicaoSenha } from "@/generated/prisma/client";
import { randomUUID } from "node:crypto";
import { normalizeIp } from "../cadastro-publico/security/normalization";

import { generateTemporaryPassword, TemporaryPasswordHmac } from "./credential";
import type {
  TemporaryPasswordRepository,
  TemporaryPasswordTransaction,
} from "./temporary-password.repository";

type PolicyProvider = {
  getTemporaryPasswordPolicy(): Promise<{
    validadeMinutos: number;
    tentativasMaximas: number;
  }>;
};

const GENERIC_ERROR =
  "Não foi possível entrar. Confira os dados e tente novamente.";

export class TemporaryPasswordError extends Error {
  constructor() {
    super(GENERIC_ERROR);
    this.name = "TemporaryPasswordError";
  }
}

export class TemporaryPasswordService {
  constructor(
    private readonly repository: TemporaryPasswordRepository,
    private readonly policy: PolicyProvider,
    private readonly hmac = new TemporaryPasswordHmac(),
    private readonly now: () => Date = () => new Date(),
  ) {}

  async issue(input: {
    userId: string;
    actorId: string;
    type: TipoRedefinicaoSenha;
    requestId?: string;
  }): Promise<{ password: string; expiresAt: Date }> {
    return this.repository.transaction((tx) =>
      this.issueInTransaction(tx, input),
    );
  }

  async prepareIssue(): Promise<{
    password: string;
    digest: string;
    expiresAt: Date;
    now: Date;
  }> {
    const { validadeMinutos } = await this.policy.getTemporaryPasswordPolicy();
    const now = this.now();
    const expiresAt = new Date(now.getTime() + validadeMinutos * 60_000);
    const password = generateTemporaryPassword();
    return { password, digest: this.hmac.digest(password), expiresAt, now };
  }

  async issueInTransaction(
    tx: TemporaryPasswordTransaction,
    input: {
      userId: string;
      actorId: string;
      type: TipoRedefinicaoSenha;
      requestId?: string;
      reason?: string | null;
    },
    prepared?: Awaited<ReturnType<TemporaryPasswordService["prepareIssue"]>>,
  ): Promise<{ password: string; expiresAt: Date }> {
    const { now, expiresAt, password, digest } =
      prepared ?? (await this.prepareIssue());
    const requestId = input.requestId ?? randomUUID();

    // An Admin UPDATE acquires this mutex again through the deferred guard.
    // Acquire it before the credential lock to agree with recovery/transfer.
    if (input.type === "ADMIN") await tx.lock("admin.transfer");
    await tx.lock(`user:${input.userId}`);
    const user = await tx.findUserById(input.userId);
    if (
      !user ||
      user.status === "INATIVO" ||
      (input.type === "ADMIN"
        ? user.tipoUsuario !== "ADMIN"
        : user.tipoUsuario !== "REGULAR")
    )
      throw new TemporaryPasswordError();
    const invalidated = await tx.invalidateActive(input.userId, now);
    for (const credentialId of invalidated) {
      await tx.audit({
        credentialId,
        actorId: input.actorId,
        action: "INVALIDACAO",
        targetId: input.userId,
        at: now,
        requestId,
        before: { status: "ATIVA" },
        after: { status: "INVALIDADA" },
      });
    }
    const credentialId = await tx.create({
      userId: input.userId,
      actorId: input.actorId,
      type: input.type,
      hmac: digest,
      expiresAt,
    });
    await tx.setMandatoryChange(input.userId, true);
    await tx.revokeSessions(input.userId);
    await tx.audit({
      credentialId,
      actorId: input.actorId,
      action: "EMISSAO",
      targetId: input.userId,
      at: now,
      requestId,
      after: {
        status: "ATIVA",
        tentativasFalhas: 0,
        ...(input.reason !== undefined
          ? { expiraEm: expiresAt.toISOString() }
          : {}),
        ...(input.reason ? { motivo: input.reason } : {}),
      },
    });
    return { password, expiresAt };
  }

  async consume(input: {
    email: string;
    password: string;
    ip: string;
    requestId?: string;
  }): Promise<{
    userId: string;
    authUserId: string;
    email: string;
  }> {
    const requestId = input.requestId ?? randomUUID();
    const email = input.email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(email) || !input.password) {
      throw new TemporaryPasswordError();
    }
    let ip: string;
    try {
      ip = normalizeIp(input.ip);
    } catch {
      throw new TemporaryPasswordError();
    }
    const ipHmac = this.hmac.digestIdentifier(`ip:${ip}`);
    const identityHmac = this.hmac.digestIdentifier(`identity:${email}`);
    const { tentativasMaximas } =
      await this.policy.getTemporaryPasswordPolicy();
    const now = this.now();

    const result = await this.repository.transaction(async (tx) => {
      for (const key of [`identity:${identityHmac}`, `ip:${ipHmac}`].sort()) {
        await tx.lock(key);
      }
      const recent = await tx.countRecentAttempts(
        ipHmac,
        identityHmac,
        new Date(now.getTime() - 15 * 60_000),
      );
      if (recent.ip >= 10 || recent.identity >= 5) return null;
      await tx.recordAttempt(ipHmac, identityHmac);
      const credential = await tx.findActiveByEmail(email);
      if (!credential) return null;
      await tx.lock(`user:${credential.usuarioAlvoId}`);
      const current = await tx.findActiveByEmail(email);
      if (!current || current.id !== credential.id) return null;

      if (current.expiraEm.getTime() <= now.getTime()) {
        await tx.updateCredential(credential.id, {
          status: "EXPIRADA",
          at: now,
        });
        await tx.audit({
          credentialId: credential.id,
          action: "EXPIRACAO",
          targetId: credential.usuarioAlvoId,
          at: now,
          requestId,
          before: { status: "ATIVA" },
          after: { status: "EXPIRADA" },
        });
        return null;
      }
      if (current.tentativasFalhas >= tentativasMaximas) {
        await tx.updateCredential(credential.id, {
          status: "INVALIDADA",
          at: now,
        });
        await tx.audit({
          credentialId: credential.id,
          action: "INVALIDACAO",
          targetId: credential.usuarioAlvoId,
          at: now,
          requestId,
          before: { status: "ATIVA" },
          after: { status: "INVALIDADA" },
        });
        return null;
      }
      if (
        !current.senhaHmac ||
        !this.hmac.verify(input.password, current.senhaHmac)
      ) {
        const failedAttempts = current.tentativasFalhas + 1;
        const previousAttempts = current.tentativasFalhas;
        await tx.updateCredential(credential.id, {
          failedAttempts,
          ...(failedAttempts >= tentativasMaximas
            ? { status: "INVALIDADA", at: now }
            : {}),
        });
        await tx.audit({
          credentialId: credential.id,
          action:
            failedAttempts >= tentativasMaximas
              ? "INVALIDACAO"
              : "TENTATIVA_FALHA",
          targetId: credential.usuarioAlvoId,
          at: now,
          failedAttempts,
          requestId,
          before: { status: "ATIVA", tentativasFalhas: previousAttempts },
          after: {
            status:
              failedAttempts >= tentativasMaximas ? "INVALIDADA" : "ATIVA",
            tentativasFalhas: failedAttempts,
          },
        });
        return null;
      }
      await tx.updateCredential(credential.id, { status: "USADA", at: now });
      await tx.audit({
        credentialId: credential.id,
        action: "USO",
        targetId: credential.usuarioAlvoId,
        at: now,
        requestId,
        before: { status: "ATIVA" },
        after: { status: "USADA" },
      });
      return {
        userId: credential.usuarioAlvoId,
        authUserId: credential.authUserId,
        email: credential.email,
      };
    });

    if (!result) throw new TemporaryPasswordError();
    return result;
  }
}
