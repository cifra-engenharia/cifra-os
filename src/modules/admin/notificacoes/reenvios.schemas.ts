import { z } from "zod";
export const REENVIO_PERMISSION = "admin.notificacoes.reenviar";
export const entregaEstados = [
  "PENDENTE",
  "PROCESSANDO",
  "ENVIADA",
  "FALHA",
  "CANCELADA",
] as const;
export const entregaResultados = [
  "ACEITA",
  "TEMPORARIA",
  "DEFINITIVA",
  "ESGOTADA",
  "INCERTA",
  "INTERROMPIDA",
] as const;
export const entregaListSchema = z.object({
  pagina: z.coerce.number().int().min(1).max(100000).default(1),
  status: z.enum(entregaEstados).optional(),
  resultado: z.enum(entregaResultados).optional(),
  destinatario: z.string().trim().max(320).default(""),
});
export const reenvioSchema = z.strictObject({
  id: z.uuid().transform((v) => v.toLowerCase()),
  ultimaTentativa: z.number().int().min(1).max(2147483645),
  confirmado: z.literal(true),
  conferencia: z.string().trim().max(500).default(""),
  aceitaRisco: z.boolean().default(false),
});
export type EntregaFilters = z.infer<typeof entregaListSchema>;
export type ReenvioInput = z.infer<typeof reenvioSchema>;
export const resultadoIncerto = (value: string | null) =>
  value === "INCERTA" || value === "INTERROMPIDA";
