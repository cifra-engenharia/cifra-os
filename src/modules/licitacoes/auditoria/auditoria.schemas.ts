import { z } from "zod";

export const AUDITORIA_PAGE_SIZE = 20;

const optionalText = z
  .string()
  .trim()
  .max(100)
  .optional()
  .catch(undefined)
  .transform((value) => value || null);

const optionalUuid = z
  .uuid()
  .optional()
  .catch(undefined)
  .transform((value) => value ?? null);

const optionalDateTime = z.iso
  .datetime({ offset: true })
  .optional()
  .catch(undefined)
  .transform((value) => value ?? null);

export const auditoriaListSchema = z
  .object({
    inicio: optionalDateTime,
    fim: optionalDateTime,
    usuarioId: optionalUuid,
    entidade: optionalText,
    acao: optionalText,
    contratoId: optionalUuid,
    pagina: z.coerce.number().int().min(1).catch(1),
  })
  .refine(
    ({ inicio, fim }) => !inicio || !fim || new Date(inicio) <= new Date(fim),
    { message: "O início do período deve ser anterior ao fim." },
  );

export type AuditoriaListInput = z.infer<typeof auditoriaListSchema>;
