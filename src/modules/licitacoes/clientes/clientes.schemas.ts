import { z } from "zod";

export const CLIENTE_PAGE_SIZE = 10;

const clienteNameSchema = z
  .string()
  .trim()
  .min(1, "Informe o nome do cliente.")
  .max(200, "O nome deve ter no máximo 200 caracteres.")
  .transform(normalizeClienteDisplayName);

export const clienteListSchema = z.object({
  busca: z.string().trim().max(200).catch(""),
  status: z.enum(["TODOS", "ATIVO", "INATIVO"]).catch("TODOS"),
  pagina: z.coerce.number().int().min(1).catch(1),
});

export const createClienteSchema = z.object({
  nome: clienteNameSchema,
});

export const updateClienteSchema = createClienteSchema.extend({
  id: z.uuid(),
  versao: z.coerce.number().int().min(1),
});

export const changeClienteStatusSchema = z.object({
  id: z.uuid(),
  versao: z.coerce.number().int().min(1),
});

export type ClienteListInput = z.infer<typeof clienteListSchema>;

export function normalizeClienteDisplayName(value: string): string {
  return value.trim().replace(/\s+/g, " ").normalize("NFKC");
}

export function normalizeClienteNameKey(value: string): string {
  return normalizeClienteDisplayName(value).toLocaleLowerCase("pt-BR");
}
