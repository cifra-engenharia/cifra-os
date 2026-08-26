import type { Prisma } from "@/generated/prisma/client";

export const AUDIT_FINANCIAL_REDACTION = "DADO_FINANCEIRO_RESTRITO";

const protectedKeys = new Set([
  "valorcontratual",
  "saldoestimado",
  "percexecutado",
  "valorgarantia",
]);
const fieldIdentifierKeys = new Set([
  "campo",
  "field",
  "nomecampo",
  "fieldname",
]);
const diffValueKeys = new Set([
  "anterior",
  "posterior",
  "antes",
  "depois",
  "before",
  "after",
  "oldvalue",
  "newvalue",
  "valor",
  "value",
]);

export function redactAuditFinancialValues(
  value: Prisma.JsonValue,
  includeFinancial = false,
): Prisma.JsonValue {
  if (includeFinancial) return value;
  if (Array.isArray(value)) {
    return value.map((item) => redactAuditFinancialValues(item));
  }
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value);
    const isProtectedDiff = entries.some(
      ([key, item]) =>
        fieldIdentifierKeys.has(normalizeKey(key)) &&
        typeof item === "string" &&
        isProtectedKey(item),
    );
    return Object.fromEntries(
      entries.map(([key, item]) => [
        key,
        isProtectedKey(key) ||
        (isProtectedDiff && diffValueKeys.has(normalizeKey(key)))
          ? AUDIT_FINANCIAL_REDACTION
          : item === undefined
            ? null
            : redactAuditFinancialValues(item),
      ]),
    );
  }
  return value;
}

function normalizeKey(key: string) {
  return key.replace(/[^a-zA-Z]/g, "").toLocaleLowerCase("pt-BR");
}

function isProtectedKey(key: string) {
  const normalized = normalizeKey(key);
  return [...protectedKeys].some(
    (protectedKey) =>
      normalized === protectedKey || normalized.endsWith(protectedKey),
  );
}
