import "server-only";

import { z } from "zod";

import { getPublicEnv } from "@/core/config/env-public";

const serverEnvSchema = z.object({
  SUPABASE_SECRET_KEY: z.string().trim().min(1),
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
