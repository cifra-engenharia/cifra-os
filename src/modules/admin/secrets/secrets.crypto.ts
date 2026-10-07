import "server-only";

import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  type KeyObject,
} from "node:crypto";
import { SecretError } from "./secrets.errors";
import { KEY_VERSION_PATTERN, type SecretKeyProvider } from "./secrets.keys";

export type SecretIdentity = { id: string; chave: string };
export type SecretEnvelope = {
  formatVersion: number;
  keyVersion: string;
  ciphertext: Uint8Array;
  nonce: Uint8Array;
  authTag: Uint8Array;
  wrappedDek: Uint8Array;
  dekNonce: Uint8Array;
  dekAuthTag: Uint8Array;
};

export const SECRET_MAX_BYTES = 65_536;
const FORMAT_VERSION = 1;

function aad(
  identity: SecretIdentity,
  version: string,
  purpose: "value" | "dek",
) {
  return Buffer.from(
    JSON.stringify([
      "cifra-os:secret",
      FORMAT_VERSION,
      version,
      identity.id,
      identity.chave,
      purpose,
    ]),
    "utf8",
  );
}

function encryptBytes(key: KeyObject | Buffer, value: Buffer, context: Buffer) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, nonce, {
    authTagLength: 16,
  });
  cipher.setAAD(context);
  const ciphertext = Buffer.concat([cipher.update(value), cipher.final()]);
  return { nonce, ciphertext, authTag: cipher.getAuthTag() };
}

function decryptBytes(
  key: KeyObject | Buffer,
  ciphertext: Uint8Array,
  nonce: Uint8Array,
  tag: Uint8Array,
  context: Buffer,
) {
  if (nonce.byteLength !== 12 || tag.byteLength !== 16) throw new Error();
  const decipher = createDecipheriv("aes-256-gcm", key, nonce, {
    authTagLength: 16,
  });
  decipher.setAAD(context);
  decipher.setAuthTag(tag);
  const partial = decipher.update(ciphertext);
  try {
    // Do not expose any plaintext before authentication succeeds at final().
    return Buffer.concat([partial, decipher.final()]);
  } finally {
    partial.fill(0);
  }
}

export class SecretCrypto {
  #keys: SecretKeyProvider;
  constructor(keys: SecretKeyProvider) {
    this.#keys = keys;
  }

  encrypt(identity: SecretIdentity, value: string): SecretEnvelope {
    let dek: Buffer | undefined;
    let plaintext: Buffer | undefined;
    try {
      if (
        typeof value !== "string" ||
        Buffer.byteLength(value, "utf8") > SECRET_MAX_BYTES
      )
        throw new Error();
      const keyVersion = this.#keys.activeVersion();
      if (!KEY_VERSION_PATTERN.test(keyVersion)) throw new Error();
      const master = this.#keys.get(keyVersion);
      dek = randomBytes(32);
      plaintext = Buffer.from(value, "utf8");
      const encrypted = encryptBytes(
        dek,
        plaintext,
        aad(identity, keyVersion, "value"),
      );
      const protectedDek = encryptBytes(
        master,
        dek,
        aad(identity, keyVersion, "dek"),
      );
      return {
        formatVersion: FORMAT_VERSION,
        keyVersion,
        ...encrypted,
        wrappedDek: protectedDek.ciphertext,
        dekNonce: protectedDek.nonce,
        dekAuthTag: protectedDek.authTag,
      };
    } catch {
      throw new SecretError("UNAVAILABLE");
    } finally {
      dek?.fill(0);
      plaintext?.fill(0);
    }
  }

  decrypt(identity: SecretIdentity, envelope: SecretEnvelope): string {
    let dek: Buffer | undefined;
    let plaintext: Buffer | undefined;
    try {
      if (
        envelope.formatVersion !== FORMAT_VERSION ||
        envelope.wrappedDek.byteLength !== 32 ||
        envelope.ciphertext.byteLength > SECRET_MAX_BYTES
      )
        throw new Error();
      const master = this.#keys.get(envelope.keyVersion);
      dek = decryptBytes(
        master,
        envelope.wrappedDek,
        envelope.dekNonce,
        envelope.dekAuthTag,
        aad(identity, envelope.keyVersion, "dek"),
      );
      if (dek.length !== 32) throw new Error();
      plaintext = decryptBytes(
        dek,
        envelope.ciphertext,
        envelope.nonce,
        envelope.authTag,
        aad(identity, envelope.keyVersion, "value"),
      );
      return plaintext.toString("utf8");
    } catch {
      throw new SecretError("UNAVAILABLE");
    } finally {
      dek?.fill(0);
      plaintext?.fill(0);
    }
  }
}
