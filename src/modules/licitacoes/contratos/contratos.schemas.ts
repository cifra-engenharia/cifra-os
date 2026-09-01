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

const requiredText = (message: string, max: number) =>
  z.string().trim().min(1, message).max(max);
const nullableText = (max: number) =>
  z.preprocess(
    (value) =>
      value === "" || value === "__EMPTY__" || value === undefined
        ? null
        : value,
    z.string().trim().max(max).nullable(),
  );
const dateOnly = (message: string) =>
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, message)
    .transform((value) => new Date(`${value}T00:00:00.000Z`));
const nullableDate = z.preprocess(
  (value) => (value === "" || value === undefined ? null : value),
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .transform((value) => new Date(`${value}T00:00:00.000Z`))
    .nullable(),
);
const decimal = (message: string) =>
  z
    .string()
    .trim()
    .regex(/^\d{1,16}(?:[.,]\d{1,2})?$/, message)
    .transform((value) => value.replace(",", "."));
const nullableDecimal = z.preprocess(
  (value) => (value === "" || value === undefined ? null : value),
  z
    .string()
    .trim()
    .regex(/^\d{1,16}(?:[.,]\d{1,2})?$/, "Informe um valor válido.")
    .transform((value) => value.replace(",", "."))
    .nullable(),
);
const nullableBoolean = z.preprocess(
  (value) => (value === "" || value === undefined ? null : value),
  z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .nullable(),
);

export const createContratoSchema = z
  .object({
    codigo: requiredText("Informe o código.", 100)
      .refine(
        (value) => value === value.toLowerCase(),
        "Use somente letras minúsculas no código.",
      )
      .refine(
        (value) => !/\s/.test(value),
        "O código não pode conter espaços.",
      ),
    nomeFantasia: requiredText("Informe o nome fantasia.", 200),
    contrato: requiredText("Informe a identificação formal do contrato.", 200),
    clienteId: z.uuid("Selecione um cliente."),
    estadoId: z.uuid("Selecione um Estado."),
    gestorId: z.uuid("Selecione um gestor."),
    diretorId: z.uuid("Selecione um diretor."),
    dtInicioCont: dateOnly("Informe a data de início."),
    dtEncExec: dateOnly("Informe o encerramento da execução."),
    dtEncVigCont: dateOnly("Informe o encerramento da vigência."),
    situacao: z.enum(["ATIVO", "SUSPENSO", "ENCERRADO", "RESCINDIDO"]),
    valorContratual: decimal("Informe o valor contratual."),
    saldoEstimado: nullableDecimal,
    percExecutado: z.preprocess(
      (value) => (value === "" || value === undefined ? null : value),
      decimal("Informe um percentual válido.")
        .refine(
          (value) => Number(value) <= 100,
          "O percentual executado deve ser de 0 a 100.",
        )
        .nullable(),
    ),
    renovavel: nullableBoolean,
    reajusteDisp: nullableBoolean,
    adtRecomendado: nullableBoolean,
    tpGarantia: nullableText(100),
    valorGarantia: nullableDecimal,
    vigGarantia: nullableDate,
    nvAlerta: z.preprocess(
      (value) => (value === "" || value === undefined ? null : value),
      z.coerce.number().int().min(1).max(5).nullable(),
    ),
    obs: nullableText(10_000),
  })
  .superRefine((data, context) => {
    if (data.dtInicioCont > data.dtEncExec) {
      context.addIssue({
        code: "custom",
        path: ["dtEncExec"],
        message: "O encerramento da execução não pode ser anterior ao início.",
      });
    }
    if (data.dtEncExec > data.dtEncVigCont) {
      context.addIssue({
        code: "custom",
        path: ["dtEncVigCont"],
        message:
          "O encerramento da vigência não pode ser anterior ao da execução.",
      });
    }
  });

export type CreateContratoInput = z.infer<typeof createContratoSchema>;

export const updateContratoSchema = z
  .object({
    id: z.uuid(),
    versao: z.coerce.number().int().positive(),
    nomeFantasia: requiredText("Informe o nome fantasia.", 200),
    contrato: requiredText("Informe a identificação formal do contrato.", 200),
    clienteId: z.uuid("Selecione um cliente."),
    estadoId: z.uuid("Selecione um Estado."),
    gestorId: z.uuid("Selecione um gestor."),
    diretorId: z.uuid("Selecione um diretor."),
    dtInicioCont: dateOnly("Informe a data de início."),
    dtEncExec: dateOnly("Informe o encerramento da execução."),
    dtEncVigCont: dateOnly("Informe o encerramento da vigência."),
    situacao: z.enum(["ATIVO", "SUSPENSO", "ENCERRADO", "RESCINDIDO"]),
    renovavel: nullableBoolean,
    reajusteDisp: nullableBoolean,
    adtRecomendado: nullableBoolean,
    tpGarantia: nullableText(100),
    vigGarantia: nullableDate,
    nvAlerta: z.preprocess(
      (value) => (value === "" || value === undefined ? null : value),
      z.coerce.number().int().min(1).max(5).nullable(),
    ),
    obs: nullableText(10_000),
    valorContratual: decimal("Informe o valor contratual.").optional(),
    saldoEstimado: nullableDecimal.optional(),
    percExecutado: z
      .preprocess(
        (value) => (value === "" ? null : value),
        decimal("Informe um percentual válido.")
          .refine(
            (value) => Number(value) <= 100,
            "O percentual executado deve ser de 0 a 100.",
          )
          .nullable(),
      )
      .optional(),
    valorGarantia: nullableDecimal.optional(),
  })
  .strict()
  .superRefine((data, context) => {
    if (data.dtInicioCont > data.dtEncExec)
      context.addIssue({
        code: "custom",
        path: ["dtEncExec"],
        message: "O encerramento da execução não pode ser anterior ao início.",
      });
    if (data.dtEncExec > data.dtEncVigCont)
      context.addIssue({
        code: "custom",
        path: ["dtEncVigCont"],
        message:
          "O encerramento da vigência não pode ser anterior ao da execução.",
      });
  });

export type UpdateContratoInput = z.infer<typeof updateContratoSchema>;

export const changeContratoStatusSchema = z.object({
  id: z.uuid(),
  versao: z.coerce.number().int().min(1),
  codigo: requiredText("Informe o código.", 100)
    .refine(
      (value) => value === value.toLowerCase(),
      "Use somente letras minúsculas no código.",
    )
    .refine((value) => !/\s/.test(value), "O código não pode conter espaços.")
    .optional(),
  justificativa: nullableText(10_000),
});

export type ChangeContratoStatusInput = z.infer<
  typeof changeContratoStatusSchema
>;
