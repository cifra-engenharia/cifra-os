import { z } from "zod";

import { CadastroPublicoError } from "../domain/errors";

const uuidSchema = z.string().uuid();

export function validateUuid(value: string): string {
  const result = uuidSchema.safeParse(value);

  if (!result.success) {
    throw new CadastroPublicoError("ENTRADA_INVALIDA");
  }

  return result.data;
}

export function addHours(value: Date, hours: number): Date {
  return new Date(value.getTime() + hours * 60 * 60 * 1_000);
}
