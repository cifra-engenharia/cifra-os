import { z } from "zod";

export const CONTRATO_PAGE_SIZE = 10;

const optionalIdSchema = z
  .preprocess((value) => (value === "" ? null : value), z.uuid().nullable())
  .catch(null);

export const contratoListSchema = z.object({
  busca: z.string().trim().max(200).catch(""),
  status: z.enum(["TODOS", "ATIVO", "INATIVO"]).catch("TODOS"),
  situacao: z
    .enum(["TODAS", "ATIVO", "SUSPENSO", "ENCERRADO", "RESCINDIDO"])
    .catch("TODAS"),
  estadoId: optionalIdSchema,
  clienteId: optionalIdSchema,
  gestorId: optionalIdSchema,
  diretorId: optionalIdSchema,
  statusVigencia: z
    .enum(["TODOS", "NAO_INICIADO", "REGULAR", "A_VENCER", "VENCIDO"])
    .catch("TODOS"),
  semaforo: z
    .enum(["TODOS", "VERDE", "AMARELO", "LARANJA", "VERMELHO"])
    .catch("TODOS"),
  pagina: z.coerce.number().int().min(1).catch(1),
});

export type ContratoListInput = z.infer<typeof contratoListSchema>;
