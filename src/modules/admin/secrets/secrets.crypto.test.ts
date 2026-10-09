import { randomBytes, randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";

import { SecretCrypto } from "./secrets.crypto";
import { EnvironmentSecretKeyProvider } from "./secrets.keys";

const key = randomBytes(32).toString("base64");
const otherKey = randomBytes(32).toString("base64");
function crypto(active = "v1", keys: Record<string, string> = { v1: key }) {
  return new SecretCrypto(
    new EnvironmentSecretKeyProvider({
      SECRETS_ACTIVE_KEY_VERSION: active,
      SECRETS_MASTER_KEYS: JSON.stringify(keys),
    }),
  );
}
const identity = { id: randomUUID(), chave: "teste.credencial" };
const value = "credencial-ficticia-çã🔒";

describe("envelope de secrets", () => {
  it("suporta string vazia e o limite UTF-8, recusando conteúdo maior", () => {
    const service = crypto();
    for (const value of ["", "á".repeat(32_768)]) {
      expect(service.decrypt(identity, service.encrypt(identity, value))).toBe(
        value,
      );
    }
    expect(() => service.encrypt(identity, "á".repeat(32_769))).toThrow(
      "Secret indisponível.",
    );
  });
  it("recupera UTF-8 com DEK, nonces e ciphertext diferentes a cada escrita", () => {
    const service = crypto();
    const first = service.encrypt(identity, value);
    const second = service.encrypt(identity, value);
    expect(service.decrypt(identity, first)).toBe(value);
    for (const field of [
      "ciphertext",
      "nonce",
      "wrappedDek",
      "dekNonce",
    ] as const) {
      expect(first[field]).not.toEqual(second[field]);
    }
    expect(first.nonce).toHaveLength(12);
    expect(first.authTag).toHaveLength(16);
    expect(first.wrappedDek).toHaveLength(32);
    expect(JSON.stringify(first)).not.toContain(value);
    expect(JSON.stringify(first)).not.toContain(key);
  });

  it.each([
    "ciphertext",
    "nonce",
    "authTag",
    "wrappedDek",
    "dekNonce",
    "dekAuthTag",
  ] as const)("rejeita adulteração de %s sem revelar conteúdo", (field) => {
    const service = crypto();
    const envelope = service.encrypt(identity, value);
    const bytes = Buffer.from(envelope[field]);
    bytes[0] ^= 1;
    expect(() =>
      service.decrypt(identity, { ...envelope, [field]: bytes }),
    ).toThrow("Secret indisponível.");
  });

  it("rejeita troca de identidade, formato, chave e tags truncadas", () => {
    const service = crypto("v1", { v1: key, v2: key });
    const envelope = service.encrypt(identity, value);
    for (const changedIdentity of [
      { ...identity, id: randomUUID() },
      { ...identity, chave: "teste.outro" },
    ]) {
      expect(() => service.decrypt(changedIdentity, envelope)).toThrow(
        "Secret indisponível.",
      );
    }
    for (const changedEnvelope of [
      { ...envelope, formatVersion: 2 },
      { ...envelope, keyVersion: "v2" },
      { ...envelope, keyVersion: "unknown" },
      { ...envelope, authTag: envelope.authTag.subarray(0, 12) },
      { ...envelope, dekAuthTag: envelope.dekAuthTag.subarray(0, 12) },
      { ...envelope, nonce: envelope.nonce.subarray(0, 8) },
      { ...envelope, wrappedDek: envelope.wrappedDek.subarray(0, 16) },
    ])
      expect(() => service.decrypt(identity, changedEnvelope)).toThrow(
        "Secret indisponível.",
      );
    expect(() =>
      crypto("v1", { v1: otherKey }).decrypt(identity, envelope),
    ).toThrow("Secret indisponível.");
  });

  it("mantém leitura antiga após troca da versão ativa, sem recriptografar", () => {
    const old = crypto().encrypt(identity, value);
    const current = crypto("v2", { v1: key, v2: otherKey });
    expect(current.decrypt(identity, old)).toBe(value);
    expect(current.encrypt(identity, value).keyVersion).toBe("v2");
    expect(() => crypto("v2", { v2: otherKey }).decrypt(identity, old)).toThrow(
      "Secret indisponível.",
    );
    const reader = new SecretCrypto(
      new EnvironmentSecretKeyProvider({
        SECRETS_MASTER_KEYS: JSON.stringify({ v1: key }),
      }),
    );
    expect(reader.decrypt(identity, old)).toBe(value);
    expect(() => reader.encrypt(identity, value)).toThrow(
      "Secret indisponível.",
    );
  });

  it.each([
    {},
    {
      SECRETS_ACTIVE_KEY_VERSION: "v1",
      SECRETS_MASTER_KEYS: "invalid-json-secret",
    },
    {
      SECRETS_ACTIVE_KEY_VERSION: "v1",
      SECRETS_MASTER_KEYS: JSON.stringify({ v1: "senha-ficticia" }),
    },
    {
      SECRETS_ACTIVE_KEY_VERSION: "v1",
      SECRETS_MASTER_KEYS: JSON.stringify({
        v1: randomBytes(31).toString("base64"),
      }),
    },
    {
      SECRETS_ACTIVE_KEY_VERSION: "v3",
      SECRETS_MASTER_KEYS: JSON.stringify({ v1: key }),
    },
    { SECRETS_ACTIVE_KEY_VERSION: "v1", SECRETS_MASTER_KEYS: "null" },
  ])("falha fechada com configuração ausente ou inválida", (env) => {
    expect(() =>
      new SecretCrypto(new EnvironmentSecretKeyProvider(env)).encrypt(
        identity,
        value,
      ),
    ).toThrow("Secret indisponível.");
  });
});
