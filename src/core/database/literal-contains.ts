// Prisma traduz contains em LIKE/ILIKE no PostgreSQL.
export function literalContains(termo: string) {
  return {
    contains: termo.replace(/[\\%_]/g, "\\$&"),
    mode: "insensitive",
  } as const;
}
