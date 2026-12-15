import { z } from "zod";

import { telefoneFuncionalSchema } from "@/modules/mapa-usuarios/mapa-usuarios.schemas";

export const perfilNomeSchema = z
  .string()
  .trim()
  .min(1, "Informe seu nome.")
  .max(200, "O nome deve ter no máximo 200 caracteres.")
  .transform((value) => value.replace(/\s+/g, " ").normalize("NFKC"));

export const updatePerfilSchema = z.strictObject({
  versao: z.number().int().positive(),
  nome: perfilNomeSchema,
  telefoneFuncional: telefoneFuncionalSchema,
  exibirFoto: z.boolean(),
});
export const senhaSchema = z.strictObject({
  operacaoId: z.uuid(),
  senhaAtual: z.string().min(1).max(1024),
  senhaNova: z.string().min(1).max(1024),
});
