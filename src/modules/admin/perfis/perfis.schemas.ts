import { z } from "zod";
import { displayNome } from "./perfis.rules";

export const cadastroSchema = z
  .object({
    nome: z.string().transform(displayNome).pipe(z.string().min(1).max(100)),
    descricao: z
      .string()
      .trim()
      .max(500)
      .nullable()
      .optional()
      .transform((value) => value || null),
  })
  .strict();
export const editarSchema = cadastroSchema.extend({
  versao: z.number().int().positive(),
});
export const previaSchema = z.object({ ativo: z.boolean() }).strict();
export const statusSchema = previaSchema.extend({
  versao: z.number().int().positive(),
  confirmado: z.literal(true),
  impacto: z.string().regex(/^[a-f0-9]{64}$/),
});
export const listSchema = z.object({
  busca: z.string().trim().max(100).default(""),
  status: z.enum(["TODOS", "ATIVO", "INATIVO"]).default("TODOS"),
  pagina: z.coerce.number().int().min(1).max(1000000).default(1),
});
