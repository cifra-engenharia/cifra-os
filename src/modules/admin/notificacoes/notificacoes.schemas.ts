import { z } from "zod";

export const notificacaoListSchema = z.strictObject({
  status: z.enum(["NOVA", "LIDA", "ARQUIVADA"]).optional(),
  pagina: z.coerce.number().int().min(1).max(1000000).default(1),
});
export type NotificacaoListInput = z.infer<typeof notificacaoListSchema>;
export const notificacaoCreateSchema = z.strictObject({
  destinatarioId: z.uuid(),
  titulo: z.string().trim().min(1).max(200),
  conteudo: z.string().trim().min(1).max(2000),
  criticidade: z.enum(["NORMAL", "ALTA"]).default("NORMAL"),
});
export const notificacaoActionSchema = z.strictObject({
  acao: z.enum(["LER", "ARQUIVAR"]),
});
export const notificacaoContextSchema = z.strictObject({
  requestId: z.uuid(),
  actorId: z.uuid().nullable(),
});
