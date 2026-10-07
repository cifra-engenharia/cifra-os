import { randomBytes, randomUUID } from "node:crypto";
import { afterAll, afterEach, describe, expect, it } from "vitest";
import { prismaTest } from "@/core/database/prisma-test";
import { SecretCrypto } from "@/modules/admin/secrets/secrets.crypto";
import { EnvironmentSecretKeyProvider } from "@/modules/admin/secrets/secrets.keys";
import { PrismaSecretRepository } from "@/modules/admin/secrets/secrets.repository";
import { SecretService } from "@/modules/admin/secrets/secrets.service";

const ids = new Set<string>();
const keys = new Set<string>();
const master = randomBytes(32).toString("base64");
const crypto = new SecretCrypto(
  new EnvironmentSecretKeyProvider({
    SECRETS_ACTIVE_KEY_VERSION: "v1",
    SECRETS_MASTER_KEYS: JSON.stringify({ v1: master }),
  }),
);
const context = { usuarioId: null, requestId: randomUUID() };

function setup() {
  const chave = `teste.secret.${randomUUID()}`;
  keys.add(chave);
  const service = new SecretService(
    [{ chave, leitores: ["leitor"], escritores: ["escritor"] }],
    new PrismaSecretRepository(prismaTest),
    crypto,
  );
  return { chave, service };
}

async function cleanup() {
  const records = await prismaTest.secret.findMany({
    where: { chave: { in: [...keys] } },
    select: { id: true },
  });
  for (const record of records) ids.add(record.id);
  if (ids.size)
    await prismaTest.auditoria.deleteMany({
      where: { entidade: "SECRET", entidadeId: { in: [...ids] } },
    });
  if (keys.size || ids.size)
    await prismaTest.secret.deleteMany({
      where: { OR: [{ chave: { in: [...keys] } }, { id: { in: [...ids] } }] },
    });
  ids.clear();
  keys.clear();
}
afterEach(cleanup);
afterAll(async () => {
  await cleanup();
  await prismaTest.$disconnect();
});

describe("persistência segura de secrets", () => {
  it("persiste somente envelope e metadados e audita sem valor ou chaves", async () => {
    const { chave, service } = setup();
    const value = "credencial-ficticia-integracao-çã🔒";
    const created = await service.create(chave, value, "escritor", context);
    expect(await service.get(chave, "leitor")).toBe(value);
    const record = await prismaTest.secret.findUniqueOrThrow({
      where: { chave },
    });
    expect(Object.keys(record).sort()).toEqual(
      [
        "id",
        "chave",
        "formatVersion",
        "keyVersion",
        "ciphertext",
        "nonce",
        "authTag",
        "wrappedDek",
        "dekNonce",
        "dekAuthTag",
        "createdAt",
      ].sort(),
    );
    expect(Buffer.from(record.ciphertext).toString("utf8")).not.toContain(
      value,
    );
    expect(JSON.stringify(record)).not.toContain(master);
    const audit = await prismaTest.auditoria.findFirstOrThrow({
      where: { entidade: "SECRET", entidadeId: created.id },
    });
    expect(audit).toMatchObject({
      acao: "CRIACAO",
      dadosAnteriores: "[PROTEGIDO]",
      dadosNovos: "[PROTEGIDO]",
      camposAlterados: ["valor"],
      criticidade: "ALTA",
      requestId: context.requestId,
    });
    expect(JSON.stringify(audit)).not.toContain(value);
    expect(JSON.stringify(audit)).not.toContain(master);
  });

  it("nega consumidor e não sobrescreve secret existente", async () => {
    const { chave, service } = setup();
    await service.create(chave, "original-ficticio", "escritor", context);
    await expect(service.get(chave, "desconhecido")).rejects.toThrow(
      "Acesso ao secret negado.",
    );
    await expect(
      service.create(chave, "outro-ficticio", "escritor", context),
    ).rejects.toThrow("Secret indisponível.");
    expect(await service.get(chave, "leitor")).toBe("original-ficticio");
    const record = await prismaTest.secret.findUniqueOrThrow({
      where: { chave },
    });
    expect(
      await prismaTest.auditoria.count({
        where: { entidade: "SECRET", entidadeId: record.id },
      }),
    ).toBe(1);
  });

  it("desfaz criação quando auditoria falha", async () => {
    const { chave, service } = setup();
    await expect(
      service.create(chave, "ficticio", "escritor", {
        ...context,
        usuarioId: randomUUID(),
      }),
    ).rejects.toThrow("Secret indisponível.");
    expect(await prismaTest.secret.count({ where: { chave } })).toBe(0);
  });

  it("rejeita ciphertext adulterado e envelope copiado de outro registro", async () => {
    const first = setup();
    const second = setup();
    await first.service.create(
      first.chave,
      "primeiro-ficticio",
      "escritor",
      context,
    );
    await second.service.create(
      second.chave,
      "segundo-ficticio",
      "escritor",
      context,
    );
    const record = await prismaTest.secret.findUniqueOrThrow({
      where: { chave: first.chave },
    });
    const envelope = {
      formatVersion: record.formatVersion,
      keyVersion: record.keyVersion,
      ciphertext: record.ciphertext,
      nonce: record.nonce,
      authTag: record.authTag,
      wrappedDek: record.wrappedDek,
      dekNonce: record.dekNonce,
      dekAuthTag: record.dekAuthTag,
    };
    await prismaTest.secret.update({
      where: { chave: second.chave },
      data: envelope,
    });
    await expect(second.service.get(second.chave, "leitor")).rejects.toThrow(
      "Secret indisponível.",
    );
    const bytes = Buffer.from(record.ciphertext);
    bytes[0] ^= 1;
    await prismaTest.secret.update({
      where: { chave: first.chave },
      data: { ciphertext: bytes },
    });
    await expect(first.service.get(first.chave, "leitor")).rejects.toThrow(
      "Secret indisponível.",
    );
  });

  it.each(
    [
      { nonce: Buffer.alloc(11) },
      { authTag: Buffer.alloc(12) },
      { wrappedDek: Buffer.alloc(31) },
      { dekNonce: Buffer.alloc(11) },
      { dekAuthTag: Buffer.alloc(12) },
      { formatVersion: 0 },
      { keyVersion: "" },
      { chave: " " },
      { ciphertext: Buffer.alloc(65_537) },
    ].map((patch) => ({ field: Object.keys(patch)[0], patch })),
  )("valida constraint de $field", async ({ patch }) => {
    const { chave } = setup();
    const identity = { id: randomUUID(), chave };
    ids.add(identity.id);
    const envelope = crypto.encrypt(identity, "ficticio");
    const data = {
      ...identity,
      ...envelope,
      ciphertext: Buffer.from(envelope.ciphertext),
      nonce: Buffer.from(envelope.nonce),
      authTag: Buffer.from(envelope.authTag),
      wrappedDek: Buffer.from(envelope.wrappedDek),
      dekNonce: Buffer.from(envelope.dekNonce),
      dekAuthTag: Buffer.from(envelope.dekAuthTag),
      ...patch,
    };
    await expect(prismaTest.secret.create({ data })).rejects.toThrow();
    expect(await prismaTest.secret.count({ where: { id: identity.id } })).toBe(
      0,
    );
  });

  it.each(["anon", "authenticated"])(
    "mantém RLS sem policies e acesso direto negado para %s",
    async (role) => {
      const { chave, service } = setup();
      await service.create(chave, "ficticio", "escritor", context);
      const [table] = await prismaTest.$queryRaw<
        Array<{ rls: boolean; policies: bigint }>
      >`
      SELECT c.relrowsecurity AS rls, COUNT(p.policyname)::bigint AS policies
      FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      LEFT JOIN pg_policies p ON p.schemaname = n.nspname AND p.tablename = c.relname
      WHERE n.nspname = 'test' AND c.relname = 'secrets' GROUP BY c.relrowsecurity
    `;
      expect(table).toEqual({ rls: true, policies: BigInt(0) });
      const result = await prismaTest
        .$transaction(async (tx) => {
          await tx.$executeRawUnsafe(
            role === "anon"
              ? "SET LOCAL ROLE anon"
              : "SET LOCAL ROLE authenticated",
          );
          return tx.$queryRaw<
            Array<{ count: bigint }>
          >`SELECT COUNT(*)::bigint AS count FROM test.secrets`;
        })
        .catch((error: unknown) => {
          // PostgreSQL may deny table privileges before evaluating RLS.
          expect(error).toMatchObject({
            meta: { driverAdapterError: { cause: { originalCode: "42501" } } },
          });
          return [{ count: BigInt(0) }];
        });
      expect(result).toEqual([{ count: BigInt(0) }]);
    },
  );

  it("criações concorrentes da mesma chave preservam um registro e uma auditoria", async () => {
    const { chave, service } = setup();
    const results = await Promise.allSettled([
      service.create(chave, "primeiro-ficticio", "escritor", {
        ...context,
        requestId: randomUUID(),
      }),
      service.create(chave, "segundo-ficticio", "escritor", {
        ...context,
        requestId: randomUUID(),
      }),
    ]);
    expect(
      results.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    expect(
      results.filter((result) => result.status === "rejected"),
    ).toHaveLength(1);
    const record = await prismaTest.secret.findUniqueOrThrow({
      where: { chave },
    });
    expect(
      await prismaTest.auditoria.count({
        where: { entidade: "SECRET", entidadeId: record.id },
      }),
    ).toBe(1);
    expect(["primeiro-ficticio", "segundo-ficticio"]).toContain(
      await service.get(chave, "leitor"),
    );
  });
});
