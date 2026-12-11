import { StatusUsuario, TipoUsuario } from "@/generated/prisma/client";
import { telefoneFuncionalSchema } from "@/modules/mapa-usuarios/mapa-usuarios.schemas";
import { z } from "zod";

export const USUARIO_PAGE_SIZE = 10;

const optionalId = z
  .string()
  .trim()
  .optional()
  .default("")
  .transform((value) => value || null)
  .pipe(z.uuid().nullable());

export const usuarioListSchema = z.object({
  busca: z.string().trim().max(200).catch(""),
  status: z.enum(["TODOS", ...Object.values(StatusUsuario)]).catch("TODOS"),
  tipo: z.enum(["TODOS", ...Object.values(TipoUsuario)]).catch("TODOS"),
  perfilId: optionalId.catch(null),
  funcionarioId: optionalId.catch(null),
  pagina: z.coerce.number().int().min(1).catch(1),
});

export type UsuarioListInput = z.infer<typeof usuarioListSchema>;

export const criarUsuarioSchema = z.object({
  funcionarioId: z.uuid(),
  email: z.string().trim().pipe(z.email().max(320)),
  perfilId: z.uuid().nullable(),
  telefoneFuncional: telefoneFuncionalSchema.optional().default(null),
});
