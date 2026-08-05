import { CategoriaCargo } from "@/generated/prisma/client";
import { z } from "zod";

export const CARGO_PAGE_SIZE = 10;

const cargoNameSchema = z
  .string()
  .trim()
  .min(1, "Informe o nome do cargo.")
  .max(150, "O nome deve ter no máximo 150 caracteres.")
  .transform(normalizeCargoDisplayName);

export const cargoListSchema = z.object({
  busca: z.string().trim().max(150).catch(""),
  status: z.enum(["TODOS", "ATIVO", "INATIVO"]).catch("TODOS"),
  pagina: z.coerce.number().int().min(1).catch(1),
});

export const createCargoSchema = z.object({
  nome: cargoNameSchema,
  categoria: z.enum(CategoriaCargo),
});

export const updateCargoSchema = createCargoSchema.extend({
  id: z.uuid(),
  versao: z.coerce.number().int().min(1),
});

export const changeCargoStatusSchema = z.object({
  id: z.uuid(),
  versao: z.coerce.number().int().min(1),
});

export type CargoListInput = z.infer<typeof cargoListSchema>;
export type CreateCargoInput = z.infer<typeof createCargoSchema>;
export type UpdateCargoInput = z.infer<typeof updateCargoSchema>;
export type ChangeCargoStatusInput = z.infer<typeof changeCargoStatusSchema>;

export function normalizeCargoDisplayName(value: string): string {
  return value.trim().replace(/\s+/g, " ").normalize("NFKC");
}

export function normalizeCargoNameKey(value: string): string {
  return normalizeCargoDisplayName(value).toLocaleLowerCase("pt-BR");
}
