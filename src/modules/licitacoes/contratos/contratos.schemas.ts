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
  semaforo: z.enum(["TODOS", "VERDE", "AMARELO", "VERMELHO"]).catch("TODOS"),
  pagina: z.coerce.number().int().min(1).catch(1),
});

export type ContratoListInput = z.infer<typeof contratoListSchema>;

const emptyToNull = (value: unknown) =>
  value === undefined ||
  value === "__EMPTY__" ||
  (typeof value === "string" && value.trim() === "")
    ? null
    : value;
const nullableText = (max: number) =>
  z.preprocess(emptyToNull, z.string().trim().max(max).nullable());
const nullableId = z.preprocess(emptyToNull, z.uuid().nullable());
const nullableDate = z.preprocess(
  emptyToNull,
  z.iso
    .date()
    .transform((value) => new Date(`${value}T00:00:00.000Z`))
    .nullable(),
);
const decimal = z
  .string()
  .trim()
  .regex(/^\d{1,16}(?:[.,]\d{1,2})?$/, "Informe um valor válido.")
  .transform((value) => value.replace(",", "."));
const nullableDecimal = z.preprocess(emptyToNull, decimal.nullable());
const nullablePercent = z.preprocess(
  emptyToNull,
  decimal
    .refine(
      (value) => Number(value) <= 100,
      "O percentual executado deve ser de 0 a 100.",
    )
    .nullable(),
);
const nullableBoolean = z.preprocess(
  emptyToNull,
  z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .nullable(),
);
const codigoSchema = z.preprocess(
  emptyToNull,
  z
    .string()
    .trim()
    .max(100)
    .refine(
      (value) => value === value.toLowerCase(),
      "Use somente letras minúsculas no código.",
    )
    .refine((value) => !/\s/.test(value), "O código não pode conter espaços.")
    .nullable(),
);

const garantiaFields = {
  tpGarantia: z.preprocess(
    emptyToNull,
    z
      .string()
      .trim()
      .max(100, "O tipo de garantia deve ter no máximo 100 caracteres.")
      .nullable(),
  ),
  valorGarantia: nullableDecimal,
  vigGarantia: nullableDate,
};
const createGarantiasSchema = z
  .array(z.object(garantiaFields).strict())
  .transform((items) =>
    items.filter(
      (item) =>
        item.tpGarantia !== null ||
        item.valorGarantia !== null ||
        item.vigGarantia !== null,
    ),
  );
const updateGarantiasSchema = z
  .array(
    z
      .object({
        ...garantiaFields,
        id: z.uuid().optional(),
        valorGarantia: nullableDecimal.optional(),
      })
      .strict(),
  )
  .superRefine((items, ctx) => {
    const ids = new Set<string>();
    items.forEach((item, index) => {
      if (item.id && ids.has(item.id))
        ctx.addIssue({
          code: "custom",
          path: [index, "id"],
          message: "ID de garantia duplicado.",
        });
      if (item.id) ids.add(item.id);
    });
  })
  .transform((items) =>
    items.filter(
      (item) =>
        item.id ||
        item.tpGarantia !== null ||
        (item.valorGarantia !== null && item.valorGarantia !== undefined) ||
        item.vigGarantia !== null,
    ),
  );

const contratoFields = {
  codigo: codigoSchema,
  nomeFantasia: nullableText(200),
  contrato: nullableText(200),
  clienteId: nullableId,
  estadoId: nullableId,
  gestorId: nullableId,
  diretorId: nullableId,
  dtInicioCont: nullableDate,
  dtInicioVigCont: nullableDate,
  dtEncExec: nullableDate,
  dtEncVigCont: nullableDate,
  situacao: z.preprocess(
    (value) => (emptyToNull(value) === null ? undefined : value),
    z.enum(["ATIVO", "SUSPENSO", "ENCERRADO", "RESCINDIDO"]).default("ATIVO"),
  ),
  valorContratual: nullableDecimal,
  saldoEstimado: nullableDecimal,
  percExecutado: nullablePercent,
  reajusteDisp: nullableBoolean,
  adtRecomendado: nullableBoolean,
  garantias: createGarantiasSchema.default([]),
  obs: nullableText(10_000),
};

function validateDates(
  data: {
    dtInicioCont: Date | null;
    dtEncExec: Date | null;
    dtInicioVigCont: Date | null;
    dtEncVigCont: Date | null;
  },
  context: z.RefinementCtx,
) {
  if (data.dtInicioCont && data.dtEncExec && data.dtInicioCont > data.dtEncExec)
    context.addIssue({
      code: "custom",
      path: ["dtEncExec"],
      message: "O encerramento da execução não pode ser anterior ao início.",
    });
  if (data.dtEncExec && data.dtEncVigCont && data.dtEncExec > data.dtEncVigCont)
    context.addIssue({
      code: "custom",
      path: ["dtEncVigCont"],
      message:
        "O encerramento da vigência não pode ser anterior ao da execução.",
    });
  if (
    data.dtInicioVigCont &&
    data.dtEncVigCont &&
    data.dtInicioVigCont > data.dtEncVigCont
  )
    context.addIssue({
      code: "custom",
      path: ["dtEncVigCont"],
      message:
        "O encerramento da vigência não pode ser anterior ao início da vigência.",
    });
}

export const createContratoSchema = z
  .object(contratoFields)
  .strict()
  .superRefine(validateDates);
export type CreateContratoInput = z.infer<typeof createContratoSchema>;
export const updateContratoSchema = z
  .object({
    ...contratoFields,
    id: z.uuid(),
    versao: z.coerce.number().int().positive(),
    valorContratual: nullableDecimal.optional(),
    saldoEstimado: nullableDecimal.optional(),
    percExecutado: nullablePercent.optional(),
    garantias: updateGarantiasSchema.optional(),
  })
  .strict()
  .superRefine(validateDates);
export type UpdateContratoInput = z.infer<typeof updateContratoSchema>;
export const changeContratoStatusSchema = z.object({
  id: z.uuid(),
  versao: z.coerce.number().int().min(1),
  codigo: codigoSchema.optional(),
  justificativa: nullableText(10_000),
});
export type ChangeContratoStatusInput = z.infer<
  typeof changeContratoStatusSchema
>;
