import { z } from "zod";

export const PRESENCA_ONLINE_WINDOW_MS = 120_000;

export const STATUS_LOCALIZACAO_VALUES = [
  "DISPONIVEL",
  "PERMISSAO_NEGADA",
  "INDISPONIVEL",
  "NAO_OBTIDA",
] as const;

export type StatusLocalizacao = (typeof STATUS_LOCALIZACAO_VALUES)[number];

const finiteLatitude = z
  .number()
  .refine((value) => Number.isFinite(value), "Latitude inválida.")
  .min(-90, "Latitude fora do intervalo.")
  .max(90, "Latitude fora do intervalo.");

const finiteLongitude = z
  .number()
  .refine((value) => Number.isFinite(value), "Longitude inválida.")
  .min(-180, "Longitude fora do intervalo.")
  .max(180, "Longitude fora do intervalo.");

const finiteAccuracy = z
  .number()
  .refine((value) => Number.isFinite(value), "Precisão inválida.")
  .min(0, "Precisão inválida.")
  .max(1_000_000, "Precisão inválida.");

const heartbeatSchema = z
  .object({
    tipo: z.literal("heartbeat"),
    localizacaoStatus: z.enum(STATUS_LOCALIZACAO_VALUES),
    latitude: finiteLatitude.optional(),
    longitude: finiteLongitude.optional(),
    precisaoMetros: finiteAccuracy.optional(),
  })
  .superRefine((data, ctx) => {
    const hasLat = data.latitude !== undefined;
    const hasLng = data.longitude !== undefined;
    if (hasLat !== hasLng) {
      ctx.addIssue({
        code: "custom",
        message: "Latitude e longitude devem ser informadas juntas.",
      });
    }
    if (data.localizacaoStatus === "DISPONIVEL" && (!hasLat || !hasLng)) {
      ctx.addIssue({
        code: "custom",
        message: "Coordenadas obrigatórias quando a localização está disponível.",
      });
    }
  });

const offlineSchema = z.object({
  tipo: z.literal("offline"),
});

export const presencaPayloadSchema = z.discriminatedUnion("tipo", [
  heartbeatSchema,
  offlineSchema,
]);

export type PresencaPayload = z.infer<typeof presencaPayloadSchema>;

export const telefoneFuncionalSchema = z
  .union([z.string(), z.null(), z.undefined()])
  .transform((value) => {
    if (typeof value !== "string") return null;
    const trimmed = value.trim().replace(/\s+/g, " ");
    return trimmed.length > 0 ? trimmed : null;
  })
  .refine(
    (value) => value === null || value.length <= 20,
    "O telefone funcional deve ter no máximo 20 caracteres.",
  )
  .refine((value) => {
    if (value === null) return true;
    const digits = value.replace(/\D/g, "");
    return digits.length >= 8 && digits.length <= 15;
  }, "Informe um telefone funcional válido com DDD.");

export function formatarTelefoneFuncional(value: string | null): string | null {
  if (!value) return null;
  const digits = value.replace(/\D/g, "");
  if (digits.length === 11) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  }
  if (digits.length === 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return value;
}
