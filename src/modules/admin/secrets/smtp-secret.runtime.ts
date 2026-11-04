import "server-only";
import { prisma } from "@/core/database/prisma";
import { requirePermission } from "@/modules/auth/authorization/authorization.server";
import { SecretCrypto } from "./secrets.crypto";
import { EnvironmentSecretKeyProvider } from "./secrets.keys";
import { PrismaSmtpSecretRepository } from "./smtp-secret.repository";
import { SmtpSecretService } from "./smtp-secret.service";
import { validateSmtpPassword } from "./smtp-validation";

export function createSmtpSecretRuntime() {
  return new SmtpSecretService(
    new PrismaSmtpSecretRepository(prisma),
    new SecretCrypto(new EnvironmentSecretKeyProvider()),
    async () => ({
      id: (await requirePermission("admin.secrets.gerenciar")).usuarioId,
    }),
    validateSmtpPassword,
  );
}
