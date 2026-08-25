import { z } from "zod";

const optionalMaximumSchema = z.preprocess(
  (value) => (value === "" || value === undefined ? null : value),
  z.coerce
    .number()
    .int("O limite final deve ser um número inteiro.")
    .min(0, "O limite final não pode ser negativo.")
    .nullable(),
);

const faixaFieldsSchema = z
  .object({
    diasMin: z.coerce
      .number()
      .int("O limite inicial deve ser um número inteiro.")
      .min(0, "O limite inicial não pode ser negativo."),
    diasMax: optionalMaximumSchema,
    statusVigencia: z.enum(["REGULAR", "A_VENCER"], {
      message: "Selecione um status de vigência válido.",
    }),
    semaforo: z.enum(["VERDE", "AMARELO", "LARANJA", "VERMELHO"], {
      message: "Selecione um semáforo válido.",
    }),
  })
  .refine(({ diasMin, diasMax }) => diasMax === null || diasMax >= diasMin, {
    path: ["diasMax"],
    message: "O limite final deve ser maior ou igual ao limite inicial.",
  });

export const createFaixaVigenciaSchema = faixaFieldsSchema;

export const updateFaixaVigenciaSchema = faixaFieldsSchema.and(
  z.object({
    id: z.uuid(),
    versao: z.coerce.number().int().min(1),
  }),
);

export const inactivateFaixaVigenciaSchema = z.object({
  id: z.uuid(),
  versao: z.coerce.number().int().min(1),
});

const reorderItemsSchema = z.array(
  z.object({
    id: z.uuid(),
    versao: z.coerce.number().int().min(1),
  }),
);

export const reorderFaixasVigenciaSchema = z.object({
  faixas: z.preprocess(
    (value) => {
      if (typeof value !== "string") return value;
      try {
        return JSON.parse(value) as unknown;
      } catch {
        return value;
      }
    },
    reorderItemsSchema.min(2, "Informe ao menos duas faixas para reordenar."),
  ),
});
