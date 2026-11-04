import "server-only";
import type { PrismaClient } from "@/generated/prisma/client";
import { writeAdminAudit } from "@/core/audit/admin-audit";
import {
  SMTP_SECRET_KEY,
  SmtpSecretError,
  type ManagedSecret,
  type SmtpSecretRepository,
} from "./smtp-secret.service";

export class PrismaSmtpSecretRepository implements SmtpSecretRepository {
  constructor(private readonly prisma: PrismaClient) {}
  async responsibleName(id: string) {
    const user = await this.prisma.usuario.findUnique({
      where: { id },
      select: { tipoUsuario: true, funcionario: { select: { nome: true } } },
    });
    return (
      user?.funcionario?.nome ??
      (user?.tipoUsuario === "ADMIN" ? "Administrador" : "Usuário sem vínculo")
    );
  }
  async read(): Promise<ManagedSecret | null> {
    // Prisma may load relations in separate statements. Keep the envelope and
    // revision consistent with writers even under READ COMMITTED isolation.
    const row = await this.prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${SMTP_SECRET_KEY}))`;
        return tx.secret.findUnique({
          where: { chave: SMTP_SECRET_KEY },
          include: { gestao: true },
        });
      },
      { maxWait: 500, timeout: 1500 },
    );
    if (!row) return null;
    if (!row.gestao || !["VALIDA", "INVALIDA"].includes(row.gestao.status))
      throw new SmtpSecretError("UNAVAILABLE");
    return {
      id: row.id,
      envelope: {
        formatVersion: row.formatVersion,
        keyVersion: row.keyVersion,
        ciphertext: row.ciphertext,
        nonce: row.nonce,
        authTag: row.authTag,
        wrappedDek: row.wrappedDek,
        dekNonce: row.dekNonce,
        dekAuthTag: row.dekAuthTag,
      },
      createdAt: row.createdAt,
      ...row.gestao,
      status: row.gestao.status as "VALIDA" | "INVALIDA",
    };
  }
  async save(next: ManagedSecret, expected: number | null, requestId: string) {
    await this.prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${SMTP_SECRET_KEY}))`;
        const row = await tx.secret.findUnique({
          where: { chave: SMTP_SECRET_KEY },
          include: { gestao: true },
        });
        if ((row?.gestao?.revisao ?? null) !== expected || (row && !row.gestao))
          throw new SmtpSecretError("CONFLICT");
        if (row?.gestao && next.versao !== row.gestao.versao) {
          await tx.secretVersao.create({
            data: {
              secretId: row.id,
              versao: row.gestao.versao,
              status: row.gestao.status,
              cadastroCreatedAt: row.createdAt,
              updatedAt: row.gestao.updatedAt,
              validatedAt: row.gestao.validatedAt,
              responsavelId: row.gestao.responsavelId,
            },
          });
        }
        const envelope = {
          ...next.envelope,
          ciphertext: Buffer.from(next.envelope.ciphertext),
          nonce: Buffer.from(next.envelope.nonce),
          authTag: Buffer.from(next.envelope.authTag),
          wrappedDek: Buffer.from(next.envelope.wrappedDek),
          dekNonce: Buffer.from(next.envelope.dekNonce),
          dekAuthTag: Buffer.from(next.envelope.dekAuthTag),
        };
        if (!row)
          await tx.secret.create({
            data: {
              id: next.id,
              chave: SMTP_SECRET_KEY,
              ...envelope,
              createdAt: next.createdAt,
            },
          });
        else if (next.versao !== row.gestao!.versao)
          await tx.secret.update({ where: { id: row.id }, data: envelope });
        const metadata = {
          versao: next.versao,
          revisao: next.revisao,
          status: next.status,
          ativa: next.ativa,
          updatedAt: next.updatedAt,
          validatedAt: next.validatedAt,
          responsavelId: next.responsavelId,
        };
        await tx.secretGestao.upsert({
          where: { secretId: next.id },
          create: { secretId: next.id, ...metadata },
          update: metadata,
        });
        await writeAdminAudit(tx, {
          entity: "SECRET",
          entityId: next.id,
          action: row ? "ATUALIZACAO" : "CRIACAO",
          actorId: next.responsavelId,
          requestId,
          severity: "ALTA",
          version: next.versao,
        });
      },
      { maxWait: 5000, timeout: 15000 },
    );
  }
}
