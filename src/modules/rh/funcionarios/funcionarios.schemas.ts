import { SexoFuncionario } from "@/generated/prisma/client";
import { z } from "zod";

import { FuncionarioError } from "./funcionarios.errors";

export const FUNCIONARIO_PAGE_SIZE = 10;

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => value || null)
    .optional()
    .default("")
    .transform((value) => value || null);

const requiredText = (message: string, max: number) =>
  z.string().trim().min(1, message).max(max).transform(normalizeSpaces);

const dateSchema = (message: string) =>
  z
    .string()
    .trim()
    .min(1, message)
    .regex(/^\d{4}-\d{2}-\d{2}$/, message)
    .transform(parseDate);

const optionalDateSchema = z
  .string()
  .trim()
  .optional()
  .default("")
  .transform((value) => (value ? parseDate(value) : null));

const optionalIdSchema = z
  .string()
  .trim()
  .optional()
  .default("")
  .transform((value) => value || null)
  .pipe(z.uuid().nullable());

const optionalIntegerSchema = z
  .union([z.literal(""), z.coerce.number().int().min(0).max(365)])
  .optional()
  .default("")
  .transform((value) => (value === "" ? null : value));

export const funcionarioListSchema = z.object({
  busca: z.string().trim().max(200).catch(""),
  situacao: z.enum(["TODOS", "ATIVO", "SEM_VINCULO_ATIVO"]).catch("TODOS"),
  cargoId: optionalIdSchema.catch(null),
  contratoId: optionalIdSchema.catch(null),
  pagina: z.coerce.number().int().min(1).catch(1),
});

export const pessoaSchema = z.object({
  nome: requiredText("Informe o nome.", 200),
  cpf: z
    .string()
    .transform(normalizeDigits)
    .refine((cpf) => cpf.length === 11, "Informe um CPF com 11 dígitos."),
  logradouro: optionalText(200),
  endereco: optionalText(200),
  bairro: optionalText(100),
  cidade: optionalText(100),
  telefone: optionalText(20),
  celular: optionalText(20),
  cep: z
    .string()
    .transform(normalizeDigits)
    .refine((cep) => cep.length === 8, "Informe um CEP com 8 dígitos."),
  sexo: z.enum(SexoFuncionario),
  possuiDeficiencia: z
    .union([z.boolean(), z.enum(["true", "false", "on", "1", "0"])])
    .optional()
    .default(false)
    .transform((value) =>
      typeof value === "boolean" ? value : ["true", "on", "1"].includes(value),
    ),
  dataNascimento: dateSchema("Informe a data de nascimento."),
});

export const vinculoSchema = z.object({
  setorId: z
    .preprocess(
      (v) => (v === "nenhum" || v === "" ? null : v),
      z.uuid().nullable(),
    )
    .optional(),
  codigo: requiredText("Informe o código do vínculo.", 100),
  dataAdmissao: dateSchema("Informe a data de admissão."),
  prazoExperienciaDias: optionalIntegerSchema,
  fimPrazoExperiencia: optionalDateSchema,
  prorrogacaoDias: optionalIntegerSchema,
  fimProrrogacao: optionalDateSchema,
});

export const lotacaoSchema = z.object({
  cargoId: optionalIdSchema,
  contratoId: optionalIdSchema,
});

export const createFuncionarioSchema = pessoaSchema
  .and(vinculoSchema)
  .and(lotacaoSchema);

export const updatePessoaSchema = pessoaSchema.extend({
  id: z.uuid(),
  versao: z.coerce.number().int().min(1),
});

export const updateVinculoSchema = vinculoSchema.omit({ codigo: true }).extend({
  id: z.uuid(),
  versao: z.coerce.number().int().min(1),
});

export const desligarVinculoSchema = z.object({
  id: z.uuid(),
  versao: z.coerce.number().int().min(1),
  dataDesligamento: dateSchema("Informe a data de desligamento."),
});

export const readmitirFuncionarioSchema = vinculoSchema
  .and(lotacaoSchema)
  .and(z.object({ funcionarioId: z.uuid() }));

export const alterarLotacaoSchema = lotacaoSchema.extend({
  vinculoId: z.uuid(),
});

export type FuncionarioListInput = z.infer<typeof funcionarioListSchema>;
export type CreateFuncionarioInput = z.infer<typeof createFuncionarioSchema>;
export type PessoaInput = z.infer<typeof pessoaSchema>;
export type VinculoInput = z.infer<typeof vinculoSchema>;
export type LotacaoInput = z.infer<typeof lotacaoSchema>;

export function normalizeDigits(value: string): string {
  return value.replace(/\D/g, "");
}

export function normalizeSpaces(value: string): string {
  return value.trim().replace(/\s+/g, " ").normalize("NFKC");
}

export function formatDateInput(value: Date | null): string {
  return value ? value.toISOString().slice(0, 10) : "";
}

export function calculateAge(birthDate: Date, reference = new Date()): number {
  let age = reference.getUTCFullYear() - birthDate.getUTCFullYear();
  const beforeBirthday =
    reference.getUTCMonth() < birthDate.getUTCMonth() ||
    (reference.getUTCMonth() === birthDate.getUTCMonth() &&
      reference.getUTCDate() < birthDate.getUTCDate());
  if (beforeBirthday) age -= 1;
  return age;
}

export function validateCpfOrThrow(cpf: string): void {
  if (!/^\d{11}$/.test(cpf)) throw new FuncionarioError("CPF_INVALIDO");
}

function parseDate(value: string): Date {
  const date = new Date(`${value}T00:00:00.000Z`);
  if (
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value
  ) {
    throw new Error("Data inválida.");
  }
  return date;
}
