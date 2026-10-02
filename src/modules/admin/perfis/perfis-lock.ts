import "server-only";
import type { Prisma } from "@/generated/prisma/client";

// Shared by profile writes and the existing manual assignment path. Acquire
// before reading profiles/users. READ COMMITTED reads then see the last commit.
export async function acquirePerfisLock(tx: Prisma.TransactionClient) {
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(173410, 10)::text`;
}
