import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../generated/prisma/client";
import { applicationDatabase } from "./environment";
import { applicationPoolConfig } from "./prisma-pool";

const { connectionString, schema } = applicationDatabase(process.env);

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

function createPrismaClient(): PrismaClient {
  const adapter = new PrismaPg(
    applicationPoolConfig(connectionString, schema),
    { schema },
  );
  return new PrismaClient({ adapter });
}

function getOrCreatePrismaClient(): PrismaClient {
  const existing = globalForPrisma.prisma;
  if (existing && "eventoCalendario" in (existing as object)) {
    return existing;
  }
  if (existing) {
    void existing.$disconnect().catch(() => undefined);
  }
  return createPrismaClient();
}

export const prisma = getOrCreatePrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
