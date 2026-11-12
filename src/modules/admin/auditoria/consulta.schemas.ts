import { z } from "zod";

const date = z.iso
  .date()
  .refine((value) => value >= "1900-01-01" && value <= "9998-12-31");
const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess(
    (v) => (v === "" || v === null ? undefined : v),
    schema.optional(),
  );
export const auditoriaFiltersSchema = z
  .object({
    inicio: optional(date),
    fim: optional(date),
    usuarioId: optional(z.union([z.uuid(), z.literal("SEM_EXECUTOR")])),
    entidade: optional(z.string().trim().min(1).max(100)),
    acao: optional(z.string().trim().min(1).max(100)),
    criticidade: optional(z.enum(["NORMAL", "ALTA"])),
    modulo: z.literal("ADMIN").optional(),
    pagina: z.coerce.number().int().min(1).max(1000000).default(1),
  })
  .strict()
  .refine(({ inicio, fim }) => !inicio || !fim || inicio <= fim, {
    message: "Período inválido.",
  });
export type AuditoriaFilters = z.infer<typeof auditoriaFiltersSchema>;

const formatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
function localDay(ms: number) {
  const parts = formatter.formatToParts(ms);
  const get = (type: string) => parts.find((p) => p.type === type)!.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}
/** First instant of a local date, including historical days with no midnight. */
function boundary(day: string) {
  const utc = Date.parse(`${day}T00:00:00Z`);
  let lo = utc - 86400000,
    hi = utc + 86400000;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (localDay(mid) < day) lo = mid + 1;
    else hi = mid;
  }
  return new Date(lo);
}
export function periodoUtc({
  inicio,
  fim,
}: Pick<AuditoriaFilters, "inicio" | "fim">) {
  return {
    ...(inicio ? { gte: boundary(inicio) } : {}),
    ...(fim
      ? {
          lt: boundary(
            new Date(Date.parse(`${fim}T00:00:00Z`) + 86400000)
              .toISOString()
              .slice(0, 10),
          ),
        }
      : {}),
  };
}
