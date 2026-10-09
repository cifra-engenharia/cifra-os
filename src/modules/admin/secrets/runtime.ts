import "server-only";

import { prisma } from "@/core/database/prisma";
import { SECRETS_ACCESS } from "./secrets.access";
import { SecretCrypto } from "./secrets.crypto";
import { EnvironmentSecretKeyProvider } from "./secrets.keys";
import { PrismaSecretRepository } from "./secrets.repository";
import { SecretService } from "./secrets.service";

export function createSecretRuntime() {
  return new SecretService(
    SECRETS_ACCESS,
    new PrismaSecretRepository(prisma),
    new SecretCrypto(new EnvironmentSecretKeyProvider()),
  );
}
