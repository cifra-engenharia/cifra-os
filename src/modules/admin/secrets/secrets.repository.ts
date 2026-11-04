import "server-only";

import { writeAdminAudit } from "@/core/audit/admin-audit";
import type { PrismaClient } from "@/generated/prisma/client";
import type { SecretEnvelope, SecretIdentity } from "./secrets.crypto";

export type SecretRecord = SecretIdentity & SecretEnvelope;
export type SecretContext = { usuarioId: string | null; requestId: string };
export interface SecretRepository {
  findByKey(chave: string): Promise<SecretRecord | null>;
  create(input: {
    record: SecretRecord;
    context: SecretContext;
  }): Promise<void>;
}

export class PrismaSecretRepository implements SecretRepository {
  constructor(
    private readonly prisma: Pick<PrismaClient, "secret" | "$transaction">,
  ) {}

  async findByKey(chave: string): Promise<SecretRecord | null> {
    return this.prisma.secret.findUnique({
      where: {
        chave,
        ...(chave === "notificacoes.smtp.senha"
          ? { gestao: { is: { ativa: true, status: "VALIDA" } } }
          : {}),
      },
      select: {
        id: true,
        chave: true,
        formatVersion: true,
        keyVersion: true,
        ciphertext: true,
        nonce: true,
        authTag: true,
        wrappedDek: true,
        dekNonce: true,
        dekAuthTag: true,
      },
    });
  }

  async create({
    record,
    context,
  }: {
    record: SecretRecord;
    context: SecretContext;
  }): Promise<void> {
    await this.prisma.$transaction(
      async (transaction) => {
        // Project only encrypted fields; neither plaintext nor a master key may
        // ever be included in a Prisma query or its error diagnostics.
        await transaction.secret.create({
          data: {
            id: record.id,
            chave: record.chave,
            formatVersion: record.formatVersion,
            keyVersion: record.keyVersion,
            ciphertext: Buffer.from(record.ciphertext),
            nonce: Buffer.from(record.nonce),
            authTag: Buffer.from(record.authTag),
            wrappedDek: Buffer.from(record.wrappedDek),
            dekNonce: Buffer.from(record.dekNonce),
            dekAuthTag: Buffer.from(record.dekAuthTag),
          },
          select: { id: true },
        });
        await writeAdminAudit(transaction, {
          entity: "SECRET",
          entityId: record.id,
          action: "CRIACAO",
          actorId: context.usuarioId,
          requestId: context.requestId,
          severity: "ALTA",
          version: 1,
        });
      },
      { maxWait: 5_000, timeout: 15_000 },
    );
  }
}
