import "server-only";

import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

import { z } from "zod";

import { getAuthRegistrationStepSecret } from "@/core/config/env-server";

import { CadastroPublicoError } from "../domain/errors";

const TOKEN_VERSION = "v1";
const TOKEN_TTL_MS = 15 * 60 * 1_000;
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;
const TOKEN_AAD = Buffer.from("cifra-os:cadastro-publico:etapa", "utf8");

const payloadSchema = z.object({
  versao: z.literal(1),
  funcionarioId: z.uuid(),
  consultaRequestId: z.uuid(),
  emitidoEm: z.number().int().nonnegative(),
  expiraEm: z.number().int().positive(),
});

export type CadastroPublicoStepPayload = z.infer<typeof payloadSchema>;

type SecretProvider = () => Buffer;
type Clock = () => Date;
type RandomBytesProvider = (size: number) => Buffer;

function encodeBase64Url(value: Buffer): string {
  return value.toString("base64url");
}

function decodeCanonicalBase64Url(value: string): Buffer {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) {
    throw new CadastroPublicoError("ENTRADA_INVALIDA");
  }

  const decoded = Buffer.from(value, "base64url");

  if (decoded.length === 0 || encodeBase64Url(decoded) !== value) {
    throw new CadastroPublicoError("ENTRADA_INVALIDA");
  }

  return decoded;
}

function requireSecret(secret: Buffer): Buffer {
  if (secret.length < 32) {
    throw new CadastroPublicoError("ENTRADA_INVALIDA");
  }

  return secret.subarray(0, 32);
}

export class CadastroPublicoStepToken {
  constructor(
    private readonly secretProvider: SecretProvider = getAuthRegistrationStepSecret,
    private readonly clock: Clock = () => new Date(),
    private readonly randomBytesProvider: RandomBytesProvider = randomBytes,
  ) {}

  emitir(input: { funcionarioId: string; consultaRequestId: string }): string {
    const now = this.clock().getTime();
    const payload = payloadSchema.parse({
      versao: 1,
      funcionarioId: input.funcionarioId,
      consultaRequestId: input.consultaRequestId,
      emitidoEm: now,
      expiraEm: now + TOKEN_TTL_MS,
    });
    const iv = this.randomBytesProvider(IV_LENGTH);
    const cipher = createCipheriv(
      "aes-256-gcm",
      requireSecret(this.secretProvider()),
      iv,
    );

    cipher.setAAD(TOKEN_AAD);

    const encrypted = Buffer.concat([
      cipher.update(JSON.stringify(payload), "utf8"),
      cipher.final(),
    ]);
    const tag = cipher.getAuthTag();

    return [
      TOKEN_VERSION,
      encodeBase64Url(iv),
      encodeBase64Url(encrypted),
      encodeBase64Url(tag),
    ].join(".");
  }

  verificar(token: string): CadastroPublicoStepPayload {
    try {
      const parts = token.split(".");

      if (parts.length !== 4 || parts[0] !== TOKEN_VERSION) {
        throw new CadastroPublicoError("ENTRADA_INVALIDA");
      }

      const iv = decodeCanonicalBase64Url(parts[1]);
      const encrypted = decodeCanonicalBase64Url(parts[2]);
      const tag = decodeCanonicalBase64Url(parts[3]);

      if (iv.length !== IV_LENGTH || tag.length !== AUTH_TAG_LENGTH) {
        throw new CadastroPublicoError("ENTRADA_INVALIDA");
      }

      const decipher = createDecipheriv(
        "aes-256-gcm",
        requireSecret(this.secretProvider()),
        iv,
      );

      decipher.setAAD(TOKEN_AAD);
      decipher.setAuthTag(tag);

      const decrypted = Buffer.concat([
        decipher.update(encrypted),
        decipher.final(),
      ]);
      const payload = payloadSchema.parse(
        JSON.parse(decrypted.toString("utf8")),
      );
      const now = this.clock().getTime();

      if (payload.emitidoEm > now || payload.expiraEm <= now) {
        throw new CadastroPublicoError("ENTRADA_INVALIDA");
      }

      return payload;
    } catch {
      throw new CadastroPublicoError("ENTRADA_INVALIDA");
    }
  }
}
