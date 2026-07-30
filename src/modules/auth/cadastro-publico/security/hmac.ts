import { createHmac } from "node:crypto";

import { getAuthRateLimitHmacSecret } from "@/core/config/env-server";

import { normalizeCpf, normalizeIp } from "./normalization";

type SecretProvider = () => Buffer;

export class CadastroPublicoHmac {
  constructor(
    private readonly secretProvider: SecretProvider = getAuthRateLimitHmacSecret,
  ) {}

  hashIp(ip: string): { hmac: string; normalized: string } {
    const normalized = normalizeIp(ip);

    return {
      normalized,
      hmac: this.hash(`ip:${normalized}`),
    };
  }

  hashCpf(cpf: string): { hmac: string; normalized: string } {
    const normalized = normalizeCpf(cpf);

    return {
      normalized,
      hmac: this.hash(`cpf:${normalized}`),
    };
  }

  private hash(value: string): string {
    return createHmac("sha256", this.secretProvider())
      .update(value, "utf8")
      .digest("hex");
  }
}
