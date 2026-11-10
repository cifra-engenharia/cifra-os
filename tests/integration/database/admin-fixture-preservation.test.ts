import { randomUUID, createHash } from "node:crypto";
import { afterAll, expect, it } from "vitest";
import { prismaTest } from "@/core/database/prisma-test";
import { withIsolatedAdminFixture } from "../admin-transfer-fixture";

afterAll(() => prismaTest.$disconnect());
async function snapshot() {
  const rows = await prismaTest.usuario.findMany({ orderBy: { id: "asc" } });
  return createHash("sha256").update(JSON.stringify(rows)).digest("hex");
}
it.each([false, true])(
  "isola Admin sintético e preserva usuários após rollback (falha=%s)",
  async (fail) => {
    const before = await snapshot();
    const operation = withIsolatedAdminFixture(async (db) => {
      expect(
        await db.usuario.count({
          where: { tipoUsuario: "ADMIN", status: "ATIVO" },
        }),
      ).toBe(0);
      await db.$transaction((tx) =>
        tx.usuario.create({
          data: {
            authUserId: randomUUID(),
            email: `fixture-${randomUUID()}@example.test`,
            tipoUsuario: "ADMIN",
            status: "ATIVO",
          },
        }),
      );
      if (fail) throw new Error("falha sintética");
    });
    if (fail) await expect(operation).rejects.toThrow("falha sintética");
    else await operation;
    expect(await snapshot()).toBe(before);
  },
);
