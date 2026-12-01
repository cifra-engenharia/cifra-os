import "server-only";

import { z } from "zod";

import { getPublicEnv } from "@/core/config/env-public";

const serverEnvSchema = z.object({
  SUPABASE_SECRET_KEY: z.string().trim().min(1),
});

const appUrlSchema = z
  .string()
  .trim()
  .transform((value, context) => {
    try {
      const url = new URL(value);

      if (
        !["http:", "https:"].includes(url.protocol) ||
        url.username.length > 0 ||
        url.password.length > 0
      ) {
        context.addIssue({
          code: "custom",
          message: "URL inválida.",
        });
        return z.NEVER;
      }

      url.pathname = url.pathname.replace(/\/+$/, "");
      const normalized = url.toString();

      return normalized.endsWith("/") ? normalized.slice(0, -1) : normalized;
    } catch {
      context.addIssue({
        code: "custom",
        message: "URL inválida.",
      });
      return z.NEVER;
    }
  });

const base64SecretSchema = z
  .string()
  .trim()
  .superRefine((value, context) => {
    const isCanonicalBase64 =
      /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(
        value,
      );

    if (!isCanonicalBase64) {
      context.addIssue({
        code: "custom",
        message: "Base64 inválido.",
      });
      return;
    }

    const decoded = Buffer.from(value, "base64");

    if (decoded.length < 32 || decoded.toString("base64") !== value) {
      context.addIssue({
        code: "custom",
        message: "Segredo inválido.",
      });
    }
  });

export function getServerEnv() {
  const publicEnv = getPublicEnv();
  const result = serverEnvSchema.safeParse({
    SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY,
  });

  if (!result.success) {
    throw new Error("Variáveis de ambiente inválidas: SUPABASE_SECRET_KEY.");
  }

  return {
    ...publicEnv,
    supabaseSecretKey: result.data.SUPABASE_SECRET_KEY,
  };
}

export function isBasicPortalsSignupEnabled(): boolean {
  const schema = process.env.DATABASE_SCHEMA ?? "public";
  return (
    schema === "dev" ||
    (schema === "public" &&
      process.env.AUTH_CADASTRO_PORTAIS_BASICOS === "true")
  );
}

export function getAuthRateLimitHmacSecret(): Buffer {
  const result = base64SecretSchema.safeParse(
    process.env.AUTH_RATE_LIMIT_HMAC_SECRET,
  );

  if (!result.success) {
    throw new Error(
      "Variáveis de ambiente inválidas: AUTH_RATE_LIMIT_HMAC_SECRET.",
    );
  }

  return Buffer.from(result.data, "base64");
}

export function getAuthRegistrationStepSecret(): Buffer {
  const result = base64SecretSchema.safeParse(
    process.env.AUTH_REGISTRATION_STEP_SECRET,
  );

  if (!result.success) {
    throw new Error(
      "Variáveis de ambiente inválidas: AUTH_REGISTRATION_STEP_SECRET.",
    );
  }

  return Buffer.from(result.data, "base64");
}

export function getAuthTemporaryPasswordHmacSecret(): Buffer {
  const result = base64SecretSchema.safeParse(
    process.env.AUTH_TEMPORARY_PASSWORD_HMAC_SECRET,
  );
  if (!result.success) {
    throw new Error(
      "Variáveis de ambiente inválidas: AUTH_TEMPORARY_PASSWORD_HMAC_SECRET.",
    );
  }
  return Buffer.from(result.data, "base64");
}

export function getAppUrl(): string {
  const result = appUrlSchema.safeParse(process.env.APP_URL);

  if (!result.success) {
    throw new Error("Variáveis de ambiente inválidas: APP_URL.");
  }

  return result.data;
}
