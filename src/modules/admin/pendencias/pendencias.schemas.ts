import { z } from "zod";

export const prioridadePendencia = z.enum([
  "BAIXA",
  "MEDIA",
  "ALTA",
  "CRITICA",
]);
export const statusPendencia = z.enum([
  "ABERTA",
  "EM_ANALISE",
  "RESOLVIDA",
  "CANCELADA",
]);
const codigo = z.string().regex(/^[A-Z][A-Z0-9_]{0,99}$/);
// This is a supplementary guard. Producers must supply operational descriptions,
// never raw errors, credentials, provider responses or request bodies.
const descricao = z
  .string()
  .trim()
  .min(1)
  .max(2000)
  .refine(
    (value) =>
      !/(?:bearer\s+\S+|(?:senha|password|token|secret|api[_-]?key|authorization)\s*[:=]\s*\S+|-----BEGIN[^\n]*KEY-----|eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)/i.test(
        value,
      ),
  );

export const ocorrenciaSchema = z.strictObject({
  modulo: codigo,
  tipo: codigo,
  origem: codigo,
  alvo: z
    .string()
    .min(1)
    .max(200)
    .regex(/^[A-Za-z0-9_:/.-]+$/),
  eventoId: z.uuid(),
  prioridade: prioridadePendencia,
  descricao,
  ocorridoEm: z.date(),
  responsavelId: z.uuid().nullable().default(null),
});

export const atualizacaoSchema = z
  .strictObject({
    id: z.uuid(),
    versao: z.number().int().positive(),
    status: statusPendencia.optional(),
    prioridade: prioridadePendencia.optional(),
    descricao: descricao.optional(),
  })
  .refine(
    (input) =>
      input.status !== undefined ||
      input.prioridade !== undefined ||
      input.descricao !== undefined,
  );

export const contextoOcorrenciaSchema = z.strictObject({
  requestId: z.uuid(),
  actorId: z.uuid().nullable(),
});
export const contextoAtualizacaoSchema = z.object({ requestId: z.uuid() });
export type OcorrenciaInput = z.output<typeof ocorrenciaSchema>;
export type PendenciaStatus = z.output<typeof statusPendencia>;
export type PendenciaPrioridade = z.output<typeof prioridadePendencia>;
