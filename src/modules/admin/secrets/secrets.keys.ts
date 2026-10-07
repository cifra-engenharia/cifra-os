import "server-only";

import { createSecretKey, type KeyObject } from "node:crypto";
import { SecretError } from "./secrets.errors";

export interface SecretKeyProvider {
  activeVersion(): string;
  get(version: string): KeyObject;
}

export const KEY_VERSION_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
type SecretKeyEnvironment = Readonly<Record<string, string | undefined>>;

/** Only server configuration may supply key material, never a request or DB row. */
export class EnvironmentSecretKeyProvider implements SecretKeyProvider {
  #environment: SecretKeyEnvironment;

  constructor(environment: SecretKeyEnvironment = process.env) {
    this.#environment = environment;
  }

  activeVersion(): string {
    const version = this.#environment.SECRETS_ACTIVE_KEY_VERSION;
    if (!version || !KEY_VERSION_PATTERN.test(version)) {
      throw new SecretError("UNAVAILABLE");
    }
    return version;
  }

  get(version: string): KeyObject {
    let bytes: Buffer | undefined;
    try {
      if (!KEY_VERSION_PATTERN.test(version)) throw new Error();
      const raw: unknown = JSON.parse(
        this.#environment.SECRETS_MASTER_KEYS ?? "",
      );
      if (raw === null || typeof raw !== "object" || Array.isArray(raw))
        throw new Error();
      if (!Object.hasOwn(raw, version)) throw new Error();
      const encoded: unknown = (raw as Record<string, unknown>)[version];
      // Canonical base64 of exactly 32 bytes; Buffer.from alone is permissive.
      if (typeof encoded !== "string" || !/^[A-Za-z0-9+/]{43}=$/.test(encoded))
        throw new Error();
      bytes = Buffer.from(encoded, "base64");
      if (bytes.length !== 32 || bytes.toString("base64") !== encoded)
        throw new Error();
      return createSecretKey(bytes);
    } catch {
      throw new SecretError("UNAVAILABLE");
    } finally {
      bytes?.fill(0);
    }
  }
}
