import "server-only";

import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { SecretAccessDefinition } from "./secrets.access";
import { SecretCrypto, SECRET_MAX_BYTES } from "./secrets.crypto";
import { SecretError } from "./secrets.errors";
import type { SecretContext, SecretRepository } from "./secrets.repository";

const keySchema = z
  .string()
  .max(150)
  .regex(/^[a-z][a-z0-9_.-]*$/);
const contextSchema = z.object({
  usuarioId: z.uuid().nullable(),
  requestId: z.uuid(),
});

export class SecretService {
  #access = new Map<
    string,
    { leitores: Set<string>; escritores: Set<string> }
  >();
  #repository: SecretRepository;
  #crypto: SecretCrypto;

  constructor(
    access: readonly SecretAccessDefinition[],
    repository: SecretRepository,
    crypto: SecretCrypto,
  ) {
    this.#repository = repository;
    this.#crypto = crypto;
    for (const definition of access) {
      if (
        !keySchema.safeParse(definition.chave).success ||
        this.#access.has(definition.chave)
      )
        throw new SecretError("INVALID");
      this.#access.set(definition.chave, {
        leitores: new Set(definition.leitores),
        escritores: new Set(definition.escritores),
      });
    }
  }

  private authorize(
    chave: string,
    consumer: string,
    permission: "leitores" | "escritores",
  ) {
    if (!this.#access.get(chave)?.[permission].has(consumer))
      throw new SecretError("DENIED");
  }

  /** Trusted server consumers only. Never return this value through an API. */
  async get(chave: string, consumer: string): Promise<string> {
    this.authorize(chave, consumer, "leitores");
    try {
      const record = await this.#repository.findByKey(chave);
      if (!record || record.chave !== chave) throw new Error();
      return this.#crypto.decrypt({ id: record.id, chave }, record);
    } catch {
      throw new SecretError("UNAVAILABLE");
    }
  }

  /** Create only. Substitution and administrative UI belong to ADM-027. */
  async create(
    chave: string,
    value: string,
    consumer: string,
    context: SecretContext,
  ): Promise<{ id: string; chave: string }> {
    this.authorize(chave, consumer, "escritores");
    const parsedContext = contextSchema.safeParse(context);
    if (
      !parsedContext.success ||
      typeof value !== "string" ||
      Buffer.byteLength(value, "utf8") > SECRET_MAX_BYTES
    )
      throw new SecretError("INVALID");
    try {
      const identity = { id: randomUUID(), chave };
      const envelope = this.#crypto.encrypt(identity, value);
      await this.#repository.create({
        record: { ...identity, ...envelope },
        context: parsedContext.data,
      });
      return identity;
    } catch {
      throw new SecretError("UNAVAILABLE");
    }
  }
}
